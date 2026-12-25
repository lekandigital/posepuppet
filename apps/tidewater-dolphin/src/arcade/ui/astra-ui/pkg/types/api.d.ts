import type { Attempt, Prefs, Session, Page, Plan, ViewState, Subject } from "./model";
import type { SignalAction } from "./water";
export type { Attempt, Prefs, Session, Page, Plan, ViewState, SignalAction, Subject, };
/** Drawn at viewport size. Readable same-origin media only. */
export type SceneSource = HTMLCanvasElement | HTMLImageElement | HTMLVideoElement | ImageBitmap | OffscreenCanvas;
export interface JournalEntry {
    name: string;
    summary: string;
    chapter?: string;
}
export interface Journal {
    stories: JournalEntry[];
    places: JournalEntry[];
    foundStories?: number;
    totalStories?: number;
    totalPlaces?: number;
    next?: string;
    location?: string;
    best?: string;
    /** Story offered on the results page. */
    highlight?: number;
    /** Entry a discovery opens. Tab 0 is Stories and tab 1 is Places. */
    discovery?: {
        tab: 0 | 1;
        index: number;
    };
    /** Place the float's log link opens. */
    float?: number;
}
/** The bay as the host reports it, for Today. */
export interface Conditions {
    title: string;
    detail: string;
}
export interface Week {
    /** Minutes on Monday through Sunday. */
    days: number[];
    streak: number;
    /** Days whose minutes are a share of the week's total, not a measurement. */
    estimated?: boolean[];
}
export interface Feed {
    session: Session;
    attempt: Attempt;
    speedLimit: number;
    /** Override the plan clock with whole seconds remaining. Use null to follow elapsed. */
    remaining: number | null;
    week: Week;
    log: Journal;
    /** Tracking progress in seconds, -1 while idle. */
    calibration: number;
    /** Optional gesture progress from tracking. The host commits the transition. */
    hold: number;
    conditions?: Conditions;
}
export type Update = Partial<Omit<Feed, "session">> & {
    session?: Partial<Session>;
    preferences?: Partial<Prefs>;
    /** Every body and craft the host can launch, in menu order. */
    subjects?: Subject[];
};
export type AstraEvent = {
    type: "navigate";
    page: Page;
} | {
    type: "preferences";
    preferences: Prefs;
} | {
    type: "launch" | "finish";
    plan: Plan;
} | {
    type: "kick" | "dive" | "cancel" | "resume" | "home";
} | {
    type: "burst";
    seconds: number;
} | {
    type: "calibrate";
    trial: boolean;
} | {
    type: "turn";
    turn: number;
    pitch: number;
} | {
    type: "signal";
    action: SignalAction;
} | {
    type: "reflect";
    feeling: number;
    effort: number;
};
export interface Backup {
    read(): Promise<unknown>;
    write(value: Prefs): Promise<void>;
}
export interface AstraOptions extends Update {
    page?: Page;
    /** Initial back stack, oldest first. */
    history?: Page[];
    view?: ViewState;
    active?: Plan | null;
    completed?: Plan | null;
    onEvent?: (event: AstraEvent) => void;
    backup?: Backup;
    scene?: SceneSource;
    /** For an external WebGL canvas, call present() immediately after drawing. */
    manualFrames?: boolean;
    /** Trusted same-origin plugin providing a WebGL world instead of a media element. */
    sceneModule?: string;
    /** Marks example input and sample records. Never reads query strings. */
    preview?: boolean;
    summaryExample?: boolean;
    /** Disable writing or restoring copies in temporary views. */
    readOnly?: boolean;
}
export interface Snapshot extends Feed {
    page: Page;
    preferences: Prefs;
    active: Plan | null;
    completed: Plan | null;
}
export interface Astra {
    update(values: Update): void;
    show(page: Page, view?: ViewState): void;
    back(): void;
    resume(): void;
    finish(): void;
    /** The body in the bay changed during an outing. The outing and its clock go on. */
    embark(animal: string): void;
    read(): Snapshot;
    present(): void;
    focus(): void;
    destroy(): void;
}
export interface Host extends Feed {
    preview: boolean;
    emit: (event: AstraEvent) => void;
    backup: Backup;
}
