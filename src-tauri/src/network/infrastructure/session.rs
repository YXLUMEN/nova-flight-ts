use crate::network::state::relay::RelayState;
use bytes::Bytes;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};

pub(crate) type Tx = mpsc::Sender<Bytes>;

#[derive(Debug)]
pub(crate) struct Session {
    pub tx: Tx,
    pub sid: u8,
}

impl Session {
    pub fn new(tx: Tx, sid: u8) -> Arc<Self> {
        Arc::new(Session { tx, sid })
    }
}

pub(crate) enum RoleContext {
    Server(Arc<Session>),
    Client(PendingSession),
}

pub(crate) struct PendingSession {
    pub token: u32,
    pub permit: oneshot::Receiver<()>,
    pub active: oneshot::Receiver<u8>,
    pub close: oneshot::Receiver<()>,
}

impl PendingSession {
    pub(crate) async fn wait_permit(&mut self) -> bool {
        // close > sleep > permit
        tokio::select! {
            biased;
            _ = &mut self.close => false,
            _ = tokio::time::sleep(Duration::from_secs(4)) => false,
            _ = &mut self.permit => true,
        }
    }

    pub(crate) async fn wait_ack(&mut self, expected_sid: u8) -> bool {
        // close > sleep > active
        tokio::select! {
            biased;
            _ = &mut self.close => false,
            _ = tokio::time::sleep(Duration::from_secs(2)) => false,
            notice = &mut self.active => {
                notice.is_ok_and(|sid| sid == expected_sid)
            },
        }
    }
}

pub(crate) struct ConnectionSlot(Arc<RelayState>);

impl ConnectionSlot {
    pub fn acquire(state: &Arc<RelayState>) -> Option<Self> {
        state
            .acquire_connection()
            .then(|| ConnectionSlot(Arc::clone(state)))
    }
}

impl Drop for ConnectionSlot {
    fn drop(&mut self) {
        self.0.release_connection();
    }
}

pub(crate) struct PendingAdmission<'a> {
    state: &'a RelayState,
    token: u32,
    settled: bool,
}

impl<'a> PendingAdmission<'a> {
    pub(crate) fn take(state: &'a RelayState, token: u32) -> Self {
        Self {
            state,
            token,
            settled: false,
        }
    }
    pub(crate) fn settle(&mut self) {
        self.settled = true;
    }
}

impl Drop for PendingAdmission<'_> {
    fn drop(&mut self) {
        if !self.settled {
            self.state.reject(self.token);
            self.settled = true;
        }
    }
}
