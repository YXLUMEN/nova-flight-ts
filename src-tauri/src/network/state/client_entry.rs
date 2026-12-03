use crate::network::infrastructure::session::{PendingSession, Session, Tx};
use std::sync::Arc;
use tokio::sync::oneshot::{Sender, channel};

pub(crate) struct PendingClient {
    tx: Tx,
    permit: Option<Sender<()>>,
    active: Option<Sender<u8>>,
    close: Option<Sender<()>>,
}

impl PendingClient {
    pub fn create(tx: Tx, token: u32) -> (PendingClient, PendingSession) {
        let (p_tx, p_rx) = channel::<()>();
        let (a_tx, a_rx) = channel::<u8>();
        let (c_tx, c_rx) = channel::<()>();

        let client = PendingClient {
            tx,
            permit: Some(p_tx),
            active: Some(a_tx),
            close: Some(c_tx),
        };
        let session = PendingSession {
            token,
            permit: p_rx,
            active: a_rx,
            close: c_rx,
        };
        (client, session)
    }

    pub(crate) fn permit(&mut self) {
        if let Some(tx) = self.permit.take() {
            let _ = tx.send(());
        }
    }

    pub(crate) fn active(&mut self, sid: u8) {
        if let Some(tx) = self.active.take() {
            let _ = tx.send(sid);
        }
    }

    //noinspection DuplicatedCode
    pub(crate) fn close(&mut self) {
        if let Some(tx) = self.close.take() {
            let _ = tx.send(());
        }
    }

    pub(crate) fn upgrade(self, sid: u8) -> Option<ActiveClient> {
        assert!(self.permit.is_none(), "upgrade before permit");
        assert!(self.active.is_none(), "upgrade before active ack");

        if self.close.is_none() {
            return None;
        }

        let session = Session::new(self.tx, sid);
        Some(ActiveClient {
            session,
            close: self.close,
        })
    }
}

pub(crate) struct ActiveClient {
    pub session: Arc<Session>,
    close: Option<Sender<()>>,
}

impl ActiveClient {
    // noinspection DuplicatedCode
    pub(crate) fn close(&mut self) {
        if let Some(tx) = self.close.take() {
            let _ = tx.send(());
        }
    }
}
