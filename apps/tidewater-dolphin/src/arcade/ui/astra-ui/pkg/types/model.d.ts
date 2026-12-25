export declare const animals: string[];
export declare const craft: string[];
export declare const roster: string[];
export type Subject = {
    name: string;
    group: "animal" | "craft";
    type: "Swim" | "Fly" | "Row";
    /** One line for Bodies & craft. */
    note?: string;
    /** An aircraft that settles on the water and lifts off again. */
    floats?: boolean;
};
export declare function setRoster(list?: Subject[]): void;
export declare const subject: (who: string) => Subject | undefined;
export declare const floats: (who: string) => boolean;
export declare const typeOf: (who: string) => "Swim" | "Fly" | "Row";
export declare const duration: string[];
export declare const minutes: number[];
export declare const energy: string[];
export declare const assist: string[];
export declare const view: string[];
export declare const themes: string[];
export declare const styles: string[];
export declare const defaults: {
    animal: string;
    duration: number;
    energy: number;
    assist: number;
    input: number;
    guide: boolean;
    theme: string;
    night: boolean;
    glass: number;
    large: boolean;
    bend: boolean;
    aim: boolean;
    flightGuided: boolean;
    sensitivity: number;
    openBay: boolean;
    sound: boolean;
    narration: boolean;
    volume: number;
    music: number;
    introduced: boolean;
    outfit: number;
    calibrated: boolean;
    upright: boolean;
};
export type Prefs = typeof defaults;
export declare function parsePrefs(data: unknown, existingNarration?: boolean): Prefs;
export type Page = "Controls" | "Today" | "Bodies & craft" | "The log" | "Help" | "Settings" | "Play" | "Paused" | "Today’s swim" | "Stand tall" | "Sea trial" | "Breach" | "Finish" | "Flight" | "Input";
export declare const menu: string[];
export type ListState = {
    query?: string;
    search?: boolean;
    index?: number;
    full?: boolean;
    detail?: boolean;
    direct?: boolean;
    scroll?: number;
};
export type ViewState = {
    gesture?: boolean;
    tab?: number;
    lists?: ListState[];
    step?: number;
    outfit?: boolean;
    help?: string;
};
export type Plan = Pick<Prefs, "animal" | "duration" | "energy">;
export declare function planOf({ animal, duration, energy }: Prefs): Plan;
export declare function activity(animal: string): "flight" | "row" | "swim";
export type Route = {
    page: Page;
    focus?: string;
    scroll?: number;
    view: ViewState;
};
export type Session = import("./water").Signals & {
    kick: number;
    burst: number;
    power: number;
    dive: boolean;
    turn: number;
    elapsed: number;
    leaps: number;
    best: number;
    /** A short prompt of the host's own, shown when no cue has the water. */
    hint?: string;
    /** How the host says the outing ended. Without it the clock decides. */
    ended?: "time" | "early";
};
export declare const initialSession: Session;
export type Attempt = {
    samples: number[] | null;
    meters: number[];
    tier: string;
    first?: boolean;
};
export declare const target: number[];
export declare const missing: Attempt;
export declare const first: Attempt;
export declare const clock: (s: number) => string;
export type UI = {
    host: import("./api").Host;
    review?: boolean;
    prefs: Prefs;
    set: (delta: Partial<Prefs>) => void;
    page: Page;
    go: (page: Page, state?: ViewState) => void;
    active: Plan | null;
    completed: (Plan & {
        sample?: boolean;
    }) | null;
    reflection: {
        feeling: number;
        effort: number;
    };
    reflect: (answer: Partial<UI["reflection"]>) => void;
    from?: Page;
    lastPlace: number;
    rememberPlace: (index: number) => void;
    back: () => void;
    launch: () => void;
    resume: () => void;
    finish: () => void;
    home: () => void;
    session: Session;
    attempt: Attempt;
    exitLabel: string;
    viewState: ViewState;
    topic: string;
    browse: (name: string) => void;
};
