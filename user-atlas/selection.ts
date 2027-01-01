export function toggleHill(ids: string[], id: string) {
  if (ids.includes(id)) return ids.filter((key) => key !== id);
  return [...ids, id];
}

export function namedHills(text: string, hills: Record<string, { name: string }>) {
  return Object.keys(hills)
    .filter((k) => k !== "all" && text.includes(hills[k].name))
    .sort((a, b) => text.indexOf(hills[a].name) - text.indexOf(hills[b].name));
}
