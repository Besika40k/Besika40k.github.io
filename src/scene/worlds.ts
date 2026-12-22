// Which world belongs to which part of the page, and the link between page and scene.

import { projects } from '@/data/projects';
import type { Project, ProjectCategory } from '@/data/types';
import type { World, WorldKind } from './surfaces';

const CATEGORY_KIND: Record<ProjectCategory, WorldKind> = {
  frontend: 'living',
  ml: 'giant',
  backend: 'rock',
  misc: 'ice',
};

export const SECTION_WORLD: Record<string, World> = {
  journey: { kind: 'giant', seed: 0 },
  projects: { kind: 'living', seed: 0 },
  skills: { kind: 'star', seed: 0 },
  achievements: { kind: 'star', seed: 0 },
};

export const categoryWorld = (category: ProjectCategory): World => ({
  kind: CATEGORY_KIND[category],
  seed: 0,
});

/** Every project has a planet of its own; the category decides what kind. */
export const projectWorld = (project: Project): World => ({
  kind: CATEGORY_KIND[project.category],
  seed: projects.indexOf(project) + 1,
});

export const worldKey = (world: World) => `${world.kind}-${world.seed}`;

let current = SECTION_WORLD.journey;
const listeners = new Set<(world: World) => void>();

/** Ask the scene to travel to another world. */
export function travelTo(world: World) {
  if (worldKey(world) === worldKey(current)) return;
  current = world;
  for (const listener of listeners) listener(world);
}

export const currentWorld = () => current;

export function onTravel(listener: (world: World) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
