// The flying animals that exist in this page (filled as the fleet builds them). Shared by the
// craft's own module and by events/bird, so that neither reaches into the other's module file.
import type { FlyingAnimal } from './FlyingAnimal';

export const animals: FlyingAnimal[] = [];
export const animal = (id: string): FlyingAnimal | null => animals.find((c) => c.id === id) ?? null;
