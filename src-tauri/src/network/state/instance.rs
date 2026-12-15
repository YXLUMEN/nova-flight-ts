use rand::RngCore;
use tokio::sync::oneshot::{Receiver, Sender, channel};

pub(crate) type RelaySecret = [u8; 32];

pub(crate) struct RelayInstance {
    pub port: u16,
    stop: Option<Sender<()>>,
    secret: Option<RelaySecret>,
}

pub(crate) struct InstanceRecord {
    pub instance: RelayInstance,
    pub secret: RelaySecret,
    pub stop: Receiver<()>,
}

impl RelayInstance {
    pub(crate) fn create(port: u16) -> InstanceRecord {
        let (tx, rx) = channel::<()>();
        let secret = Self::gen_secret();

        let instance = RelayInstance {
            port,
            stop: Some(tx),
            secret: Some(secret),
        };
        InstanceRecord {
            instance,
            stop: rx,
            secret,
        }
    }

    pub(crate) fn secret(&self) -> Option<&RelaySecret> {
        self.secret.as_ref()
    }

    pub(crate) fn burnout_secret(&mut self) {
        if let Some(mut key) = self.secret.take() {
            key.fill(0);
        }
    }

    pub(crate) fn stop(&mut self) -> bool {
        self.stop.take().is_some_and(|tx| {
            let _ = tx.send(());
            true
        })
    }

    fn gen_secret() -> [u8; 32] {
        let mut secret = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut secret);
        secret
    }
}
