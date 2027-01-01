use crate::network::infrastructure::errors::RegisterError;
use crate::network::infrastructure::header::{
    CLIENT_REG_MAGIC, CLIENT_REG_PACKET_LEN, CLIENT_REG_VERSION, DUPLICATE_PLAYER,
    INVALID_REGISTER_PACKET, REG_CLIENT,
};
use crate::network::infrastructure::net::{send_code, send_timeout};
use crate::network::infrastructure::protocol::{Attached, ClientActive, ClientAttached, Detached};
use crate::network::infrastructure::session::{PendingSession, RoleContext, Tx};
use crate::network::relay::client::{ClientContext, client_relay};
use crate::network::relay::relay_server::NEXT_SESSION_ID;
use crate::network::state::client_entry::PendingClient;
use crate::network::state::relay::RelayState;
use bytes::Bytes;
use dashmap::Entry;
use futures_util::stream::SplitStream;
use log::debug;
use std::net::SocketAddrV4;
use std::time::Duration;
use tokio::net::TcpStream;
use tokio_tungstenite::WebSocketStream;

pub(crate) async fn attach_client(
    state: &RelayState,
    tx: Tx,
    addr: &SocketAddrV4,
    incoming: Bytes,
) -> Result<RoleContext, RegisterError> {
    use crate::network::infrastructure::session::PendingAdmission;

    if !is_valid_client_registration(&incoming) {
        send_code(&tx, INVALID_REGISTER_PACKET);
        return Err(RegisterError::InvalidPacket);
    }

    let token = state.next_token();
    match state.open(token) {
        Entry::Occupied(_) => {
            send_code(&tx, DUPLICATE_PLAYER);
            Err(RegisterError::DuplicateClient)
        }
        Entry::Vacant(v) => {
            let (client, session) = PendingClient::create(tx, token);
            // lock release here
            // change sequence of acquire lock may cost deadlock, must check it
            v.insert(client);

            let mut adm = PendingAdmission::take(state, token);
            // server not exist, registry never success
            let server = state
                .get_server()
                .await
                .ok_or(RegisterError::ServerNotExist)?;

            let attached = ClientAttached {
                token,
                host: &addr.ip(),
            };
            // if failed, server never know new client
            send_timeout(&server.tx, attached, Duration::from_secs(2))
                .await
                .ok_or(RegisterError::Timeout)?;
            adm.settle();

            debug!("Client \"{}\" registered from \"{}\"", token, &addr);

            Ok(RoleContext::Client(session))
        }
    }
}

fn is_valid_client_registration(incoming: &[u8]) -> bool {
    incoming.len() == CLIENT_REG_PACKET_LEN
        && incoming[0] == REG_CLIENT
        && incoming[1..1 + CLIENT_REG_MAGIC.len()] == CLIENT_REG_MAGIC[..]
        && incoming[1 + CLIENT_REG_MAGIC.len()] == CLIENT_REG_VERSION
}

pub(crate) async fn play_client(
    state: &RelayState,
    mut pending: PendingSession,
    address: &SocketAddrV4,
    reader: SplitStream<WebSocketStream<TcpStream>>,
) -> Option<u8> {
    use crate::network::infrastructure::session::PendingAdmission;

    let token = pending.token;
    let mut adm = PendingAdmission::take(state, token);
    pending.wait_permit().await.then_some(())?;

    debug!("Client \"{}\" released", token);

    let sid = NEXT_SESSION_ID.alloc()?;
    // server must exist
    let Some(server) = state.get_server().await else {
        return Some(sid);
    };

    // notice server before active session
    // mustn't drop the active packet, because the relay has no means to remove that record, yet.
    let active = ClientActive {
        sid,
        token,
        address,
    };
    let success = send_timeout(&server.tx, active, Duration::from_secs(2)).await;
    if !success {
        return Some(sid);
    }

    // make sure server clean old sid.
    // after this, new session will not receive old session's flying message
    let ack = pending.wait_ack(sid).await;
    if !ack {
        return Some(sid);
    }

    // try upgrade session.
    let Some(session) = state.upgrade(sid, token) else {
        return Some(sid);
    };
    adm.settle();
    drop(adm);

    // feed back client
    let attached = Attached { sid };
    send_timeout(&session.tx, attached, Duration::from_secs(2)).await;
    client_relay(ClientContext {
        state,
        session: &*session,
        reader,
        close_rx: pending.close,
    })
    .await;

    // remove record and notice, it's ok that loss this `Detached`
    state.remove(sid);
    send_timeout(&server.tx, Detached { sid }, Duration::from_secs(2)).await;
    Some(sid)
}
