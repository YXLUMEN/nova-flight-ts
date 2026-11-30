import type {SoundEvent} from "./SoundEvent.ts";
import type {SoundResource} from "../resource/SoundResource.ts";
import {clamp} from "../utils/math/math.ts";
import {ResourceManager} from "../resource/ResourceManager.ts";
import {Resources} from "../resource/Resources.ts";
import {Settings} from "../client/settings/Settings.ts";

export class SoundSystem {
    private readonly module: SoundResource;
    private readonly activeLoops: Map<SoundEvent, AudioBufferSourceNode> = new Map();
    private readonly lastSoundAt: Map<SoundEvent, number> = new Map();
    private readonly audioContext: AudioContext;
    private readonly gainNode: GainNode;

    public constructor() {
        this.module = ResourceManager.get(Resources.SOUND);
        this.audioContext = new AudioContext();
        this.gainNode = this.audioContext.createGain();
        this.gainNode.connect(this.audioContext.destination);

        this.gainNode.gain.value = Settings.SOUND_VOLUME.get();
        Settings.SOUND_VOLUME.onChange(v => this.gainNode.gain.value = v);
    }

    public playSound(event: SoundEvent, volume?: number, pitch?: number): void {
        this.loadSound(event, volume, pitch, false);
    }

    public playLoopSound(event: SoundEvent, volume?: number, pitch?: number): void {
        if (this.activeLoops.has(event)) return;

        if (this.activeLoops.size >= 8) {
            const entry = this.activeLoops.entries().next().value;
            if (entry) {
                entry[1].stop();
                this.activeLoops.delete(entry[0]);
            }
        }

        this.loadSound(event, volume, pitch, true);
    }

    private loadSound(event: SoundEvent, volume: number = 1, pitch: number = 1, loop: boolean = false): void {
        if (this.audioContext.state === 'suspended') return;

        const now = performance.now();
        const last = this.lastSoundAt.get(event);
        if (last !== undefined && now - last <= 25) return;

        const buffers = this.module.buffers.get(event.id);
        if (!buffers || buffers.length === 0) return;
        this.lastSoundAt.set(event, now);

        const buffer = buffers[(Math.random() * buffers.length) | 0];
        const source = this.audioContext.createBufferSource();

        source.buffer = buffer;
        source.loop = loop;
        source.playbackRate.value = pitch;

        const gainNode = this.audioContext.createGain();
        gainNode.gain.value = clamp(volume, 0, 1);

        source.connect(gainNode);
        gainNode.connect(this.gainNode);
        source.start(0);

        if (loop) this.activeLoops.set(event, source);
    }

    public stopLoopSound(event: SoundEvent): boolean {
        const source = this.activeLoops.get(event);
        if (source) {
            source.stop();
            this.activeLoops.delete(event);
            return true;
        }
        return false;
    }

    public stopAll() {
        for (const sound of this.activeLoops.values()) {
            sound.stop();
        }
        this.activeLoops.clear();
    }

    public pauseAll(): Promise<void> {
        return this.audioContext.suspend();
    }

    public resumeAll(): Promise<void> {
        return this.audioContext.resume();
    }
}