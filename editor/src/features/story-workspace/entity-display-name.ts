type NamedEntity = {
  id: string;
  name?: string;
  title?: string;
};

export function sceneDisplayName(scene: NamedEntity): string {
  const name = scene.name?.trim();
  if (name?.length) {
    return name;
  }
  const title = scene.title?.trim();
  if (title?.length) {
    return title;
  }
  return scene.id;
}

export function actDisplayName(act: NamedEntity): string {
  const name = act.name?.trim();
  if (name?.length) {
    return name;
  }
  const title = act.title?.trim();
  if (title?.length) {
    return title;
  }
  return act.id;
}

export function beatDisplayName(beat: NamedEntity): string {
  const name = beat.name?.trim();
  if (name?.length) {
    return name;
  }
  const title = beat.title?.trim();
  if (title?.length) {
    return title;
  }
  return beat.id;
}

export function setDisplayName(set: NamedEntity): string {
  const name = set.name?.trim();
  if (name?.length) {
    return name;
  }
  const title = set.title?.trim();
  if (title?.length) {
    return title;
  }
  return set.id;
}

export function locationDisplayName(location: NamedEntity): string {
  const name = location.name?.trim();
  if (name?.length) {
    return name;
  }
  const title = location.title?.trim();
  if (title?.length) {
    return title;
  }
  return location.id;
}