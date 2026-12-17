use crate::network::infrastructure::errors::RegisterError;
use crate::network::infrastructure::header::DUPLICATE_SERVER;
use crate::network::infrastructure::net::{send_code, send_timeout};
use crate::network::infrastructure::protocol::Attached;
use crate::network::infrastructure::session::{RoleContext, Session, Tx};
use crate::network::infrastructure::util::constant_time_eq;
use crate::network::relay::relay_server::{NEXT_SESSION_ID, RELAY_CELL};
use crate::network::relay::server::{ServerContext, server_relay};
use crate::network::state::relay::RelayState;
use bytes::Bytes;
use futures_util::stream::SplitStream;
use log::info;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpStream;
use tokio_tungstenite::WebSocketStream;

pub(crate) async fn attach_server(
    state: &RelayState,
    tx: Tx,
    incoming: Bytes,
) -> Result<RoleContext, RegisterError> {
    if incoming.len() != 33 {
        return Err(RegisterError::InvalidPacket);
    }

    let server = state.get_server().await;
    if server.is_some() {
        send_code(&tx, DUPLICATE_SERVER);
        return Err(RegisterError::DuplicateServer);
    }

    let provided_secret = &incoming[1..33];

    // check secret
    let state_cell = RELAY_CELL
        .get()
        .ok_or(RegisterError::Internal("Server manager not initialized"))?;

    let mut guard = state_cell.lock().await;
    let instance = guard
        .as_mut()
        .ok_or(RegisterError::Internal("Missing relay instance"))?;

    let expected_secret = instance.secret().ok_or(RegisterError::SecretBurnout)?;
    if !constant_time_eq(provided_secret, expected_secret) {
        // also feedback duplicate server
        send_code(&tx, DUPLICATE_SERVER);
        return Err(RegisterError::SecretMismatch);
    }

    let sid = NEXT_SESSION_ID
        .alloc()
        .ok_or(RegisterError::Internal("No session id allocated"))?;

    let session = Session::new(tx, sid);
    if let Err(e) = state.register_server(session.clone()).await {
        NEXT_SESSION_ID.dealloc(sid);
        return Err(RegisterError::Internal(e));
    }

    // destroy key
    instance.burnout_secret();
    drop(guard);

    let packet = Attached { sid };
    send_timeout(&session.tx, packet, Duration::from_secs(2)).await;
    info!("Server registered with id {}", sid);
    Ok(RoleContext::Server(session))
}

pub(crate) async fn play_server(
    state: &RelayState,
    session: &Arc<Session>,
    reader: SplitStream<WebSocketStream<TcpStream>>,
) -> Option<u8> {
    server_relay(ServerContext {
        state,
        session,
        reader,
    })
    .await;

    // clean up
    if state
        .get_server()
        .await
        .as_ref()
        .map(|s| Arc::ptr_eq(s, session))
        .unwrap_or(false)
    {
        info!("Server disconnected");
        // send close and remove all records
        state.close_clients();
        state.clear_server().await;
    }

    Some(session.sid)
}
