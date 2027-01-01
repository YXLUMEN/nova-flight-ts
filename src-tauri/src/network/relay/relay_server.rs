use crate::network::cmd::is_open;
use crate::network::infrastructure::constant::{
    HANDSHAKE_TIMEOUT, MAX_BACKOFF, MAX_CONNECTION, MAX_SESSION, REGISTER_TIMEOUT,
    SEND_DRAIN_TIMEOUT, SHUTDOWN_TIMEOUT, WRITE_CLOSE_TIMEOUT, WS_BUFFER, WS_MAX_MESSAGE,
};
use crate::network::infrastructure::errors::RegisterError;
use crate::network::infrastructure::header::{REG_CLIENT, REG_SERVER};
use crate::network::infrastructure::heartbeat::Pinger;
use crate::network::infrastructure::session::{ConnectionSlot, RoleContext, Tx};
use crate::network::infrastructure::session_alloc::SessionAllocator;
use crate::network::relay::attach_client::{attach_client, play_client};
use crate::network::relay::attach_server::{attach_server, play_server};
use crate::network::state::instance::RelayInstance;
use crate::network::state::relay::RelayState;
use bytes::Bytes;
use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{SinkExt, StreamExt};
use log::{debug, error, info, log};
use std::net::{SocketAddr, SocketAddrV4};
use std::sync::{Arc, LazyLock};
use std::time::Duration;
use tokio::io;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{Mutex, OnceCell, mpsc, oneshot};
use tokio::time::timeout;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::protocol::WebSocketConfig;
use tokio_tungstenite::{WebSocketStream, accept_async_with_config};

type InstanceCell = OnceCell<Mutex<Option<RelayInstance>>>;

pub(crate) static RELAY_CELL: InstanceCell = OnceCell::const_new();
pub(crate) static NEXT_SESSION_ID: LazyLock<SessionAllocator> =
    LazyLock::new(|| SessionAllocator::new());

pub async fn run_ws_server(
    listener: TcpListener,
    state: Arc<RelayState>,
    mut stop: oneshot::Receiver<()>,
) {
    let mut ctx = AcceptCtx::new();

    loop {
        tokio::select! {
            biased;
            _ = &mut stop => {
                info!("Shutting down relay server");
                state.schedule_shutdown();
                break;
            }
            accept_res = listener.accept() => {
                if state.is_shutdown() {
                    break;
                }

                if let AcceptResult::Break = accept_tcp(accept_res, &state, &mut ctx).await {
                    break;
                };
            }
        }
    }

    if let Err(_) = timeout(SHUTDOWN_TIMEOUT, async {
        state.clear_server().await;
        state.clear_clients();
        state.unban_all().await;
    })
    .await
    {
        error!("Waiting cleaning timeout");
    };

    drop(state);
    info!("Relay server shutdown");

    // drop global instance
    if let Some(state_cell) = RELAY_CELL.get() {
        state_cell.lock().await.take();
    }
}

enum AcceptResult {
    Break,
    Continue,
}

struct AcceptCtx {
    consecutive_errors: u8,
    backoff: Duration,
}
impl AcceptCtx {
    fn new() -> Self {
        AcceptCtx {
            consecutive_errors: 0,
            backoff: Duration::from_millis(100),
        }
    }

    fn reset(&mut self) {
        self.consecutive_errors = 0;
        self.backoff = Duration::from_millis(100);
    }

    fn err_limit(&mut self) -> bool {
        self.consecutive_errors += 1;
        self.consecutive_errors >= 20
    }

    async fn take_backoff(&mut self) {
        tokio::time::sleep(self.backoff).await;
        self.backoff = std::cmp::min(self.backoff * 2, MAX_BACKOFF);
    }
}

async fn accept_tcp(
    accept_res: io::Result<(TcpStream, SocketAddr)>,
    state: &Arc<RelayState>,
    ctx: &mut AcceptCtx,
) -> AcceptResult {
    match accept_res {
        Ok((stream, address)) => {
            ctx.reset();

            let SocketAddr::V4(addr_v4) = address else {
                debug!("Only support Ipv4 {}", address);
                return AcceptResult::Continue;
            };

            let is_local = address.ip().is_loopback();
            if !is_open() && !is_local {
                debug!("Rejected non-local connection from {}", address);
                return AcceptResult::Continue;
            }

            if !state.can_accept_connect() {
                debug!("Rejected non-local connection from {}", address);
                return AcceptResult::Continue;
            }

            let is_banned = state.is_banned(&address.ip()).await;
            if is_banned {
                debug!("A banned IP attempt to connect {}", address);
                return AcceptResult::Continue;
            }

            // every live connection holds a slot, handshaking ones included
            let Some(slot) = ConnectionSlot::acquire(&state) else {
                debug!(
                    "Connection limit reached ({}), rejecting {}",
                    MAX_CONNECTION, address
                );
                return AcceptResult::Continue;
            };

            // active sessions are bounded by the session id space
            if state.active_len() >= MAX_SESSION as usize {
                debug!(
                    "Session limit reached ({}), rejecting {}",
                    MAX_SESSION, address
                );
                return AcceptResult::Continue;
            }

            tokio::spawn(handle_connection(stream, addr_v4, state.clone(), slot));
            AcceptResult::Continue
        }
        Err(e) => {
            error!("Accept error: {}", e);
            if ctx.err_limit() {
                error!("Too many accept errors, shutting down relay server task");
                state.schedule_shutdown();
                return AcceptResult::Break;
            }
            ctx.take_backoff().await;
            AcceptResult::Continue
        }
    }
}

fn ws_conf() -> Option<WebSocketConfig> {
    let conf = WebSocketConfig::default()
        .read_buffer_size(WS_BUFFER) // read buffer, can expand
        .write_buffer_size(WS_BUFFER) // only affects the initial capacity
        .max_write_buffer_size(WS_MAX_MESSAGE * 4)
        .max_message_size(Some(WS_MAX_MESSAGE))
        .max_frame_size(Some(WS_MAX_MESSAGE))
        .accept_unmasked_frames(false);
    Some(conf)
}

async fn handle_connection(
    stream: TcpStream,
    address: SocketAddrV4,
    state: Arc<RelayState>,
    _slot: ConnectionSlot,
) {
    if state.is_shutdown() {
        debug!("Rejecting new connection: server shutting down");
        return;
    }

    let ws_stream = match timeout(
        HANDSHAKE_TIMEOUT,
        accept_async_with_config(stream, ws_conf()),
    )
    .await
    {
        Ok(Ok(ws)) => ws,
        Ok(Err(e)) => {
            debug!("WebSocket handshake failed: {}", e);
            return;
        }
        Err(_) => {
            debug!("WebSocket handshake timed out from {}", address);
            return;
        }
    };

    // ws + mpsc
    let (writer, mut reader) = ws_stream.split();
    let (tx, rx) = mpsc::channel::<Bytes>(256);

    // send to this connection
    let mut send_task = tokio::spawn(start_send(rx, writer));

    debug!("Start to registry for \"{}\"", &address);

    let role = match attach_session(&state, tx, &mut reader, &address).await {
        Ok(s) => s,
        Err(e) => {
            log!(e.level(), "Registration failed from {}: {}", &address, e);
            return;
        }
    };

    // send to opposite
    // return None mean alloc fail, nothing need deallocate
    let sid_option = match role {
        RoleContext::Server(session) => play_server(&state, &session, reader).await,
        RoleContext::Client(session) => play_client(&state, session, &address, reader).await,
    };

    debug!(
        "left \"{}\" active, pending \"{}\", connection \"{}\"",
        state.active_len(),
        state.pending_len(),
        state.connection_len()
    );

    if let Some(sid) = sid_option {
        NEXT_SESSION_ID.dealloc(sid);
    }

    match timeout(SEND_DRAIN_TIMEOUT, &mut send_task).await {
        Ok(Ok(())) => {}
        Ok(Err(e)) if e.is_panic() => error!("Send task panicked: {}", e),
        Ok(Err(_)) => {} // canceled
        Err(_) => {
            debug!("Send task still blocked after drain timeout, aborting");
            send_task.abort();
            let _ = send_task.await;
        }
    };
}

/// spawn this, it will recv from channel and send to ws.
/// Furthermore, start a ping interval.
async fn start_send(
    mut rx: mpsc::Receiver<Bytes>,
    mut writer: SplitSink<WebSocketStream<TcpStream>, Message>,
) {
    let mut pinger = Pinger::new();

    loop {
        tokio::select! {
            msg = rx.recv() => {
                let Some(msg) = msg else {
                    break;
                };
                if let Err(e) = writer.send(Message::Binary(msg)).await {
                    error!("ws write failed: {}", e);
                    break;
                }
            },
            ping = pinger.next() => {
                if let Err(e) = writer.send(ping).await {
                    error!("ws ping failed: {}", e);
                    break;
                }
            }
        }
    }

    let _ = timeout(WRITE_CLOSE_TIMEOUT, writer.close()).await;
    drop(rx);
}

async fn attach_session(
    state: &RelayState,
    tx: Tx,
    reader: &mut SplitStream<WebSocketStream<TcpStream>>,
    addr: &SocketAddrV4,
) -> Result<RoleContext, RegisterError> {
    // wait first message
    let msg = timeout(REGISTER_TIMEOUT, reader.next())
        .await
        .map_err(|_| RegisterError::Timeout)?;

    let incoming = match msg {
        Some(Ok(Message::Binary(p))) => p,
        Some(Ok(Message::Close(_))) => return Err(RegisterError::ChannelClosed),
        _ => return Err(RegisterError::InvalidPacket),
    };

    if incoming.is_empty() {
        return Err(RegisterError::EmptyPacket);
    }

    match incoming[0] {
        REG_SERVER => attach_server(state, tx, incoming).await,
        REG_CLIENT => attach_client(state, tx, addr, incoming).await,
        _ => Err(RegisterError::NotRegisterPacket),
    }
}
