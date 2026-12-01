export const MAX_ANCHOR_NAME = 100;
export const MAX_LINK_LABEL = 140;
export const MAX_LINK_DESTINATION = 2048;
export const MAX_LINKS_PER_REGION = 12;

export type NavigationDestination =
  | { kind: "anchor"; regionId: string; hint?: string }
  | { kind: "file"; path: string }
  | { kind: "web"; url: string };

export interface NavigationLink {
  id: string;
  label: string;
  destination: NavigationDestination;
  inlineText?: string;
}

const control = /[\x00-\x1f\x7f]/;

export function anchorName(value: string) {
  const name = value.trim().normalize("NFC");
  if (name.length > MAX_ANCHOR_NAME || control.test(name))
    throw new Error("Use até 100 caracteres para o nome da âncora.");
  return name;
}

export function webDestination(value: string) {
  const text = value.trim();
  if (text.length <= MAX_LINK_DESTINATION && /^https?:\/\//i.test(text) && !control.test(text) && !text.includes("\\")) {
    try {
      const url = new URL(text);
      if (!url.username && !url.password && url.href.length <= MAX_LINK_DESTINATION)
        return url.href;
    } catch {
      // Invalid or unsupported address.
    }
  }
  throw new Error("Informe um endereço http:// ou https://, sem usuário ou senha.");
}

// Stored paths use forward slashes on every system. Paths are not URLs.
export function worksheetLinkPath(value: string) {
  const path = value.trim();
  const invalid = () => new Error("Informe um caminho relativo para um arquivo .mathstruct, usando / entre pastas.");
  if (!path || path.length > MAX_LINK_DESTINATION || path.startsWith("/") ||
      control.test(path) || /[\\:*?"<>|]/.test(path) || !/[^/]\.mathstruct$/i.test(path))
    throw invalid();
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part) throw invalid();
    if (part === ".") continue;
    if (part === "..") {
      if (parts.length && parts.at(-1) !== "..") parts.pop();
      else parts.push(part);
    } else {
      if (/[. ]$/.test(part) || /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part))
        throw invalid();
      parts.push(part);
    }
  }
  return parts.join("/");
}

function resolveParts(directory: string[], relative: string) {
  const result = [...directory];
  for (const part of worksheetLinkPath(relative).split("/")) {
    if (part === "..") {
      if (!result.length) throw new Error("O vínculo sai da pasta selecionada ou da raiz do disco.");
      result.pop();
    } else result.push(part);
  }
  return result;
}

// On the web all members are relative to a folder explicitly selected by the user.
export function browserLinkMember(source: string, relative: string) {
  return resolveParts(source.split("/").slice(0, -1), relative).join("/");
}

function relativeParts(from: string[], to: string[], equal: (a: string, b: string) => boolean) {
  const directory = from.slice(0, -1);
  let shared = 0;
  while (shared < directory.length && shared < to.length - 1 && equal(directory[shared], to[shared]))
    shared++;
  return worksheetLinkPath([...directory.slice(shared).map(() => ".."), ...to.slice(shared)].join("/"));
}

export function relativeBrowserLink(source: string, target: string) {
  return relativeParts(source.split("/"), target.split("/"), (a, b) => a === b);
}

function absoluteParts(path: string) {
  const windows = /^(?:[a-z]:[\\/]|[\\]{2})/i.test(path);
  const slash = windows ? path.replaceAll("\\", "/").replace(/^\/\/\?\/UNC\//i, "//").replace(/^\/\/\?\//, "") : path;
  const root = (windows ? /^(?:[a-z]:\/|\/\/[^/]+\/[^/]+\/)/i : /^\//).exec(slash)?.[0];
  if (!root) throw new Error("Abra ou salve a memória antes de usar um vínculo de arquivo.");
  const parts = slash.slice(root.length).split("/").filter(Boolean);
  return { root, parts, windows };
}

export function nativeLinkPath(source: string, relative: string) {
  const { root, parts, windows } = absoluteParts(source);
  const path = root + resolveParts(parts.slice(0, -1), relative).join("/");
  return windows ? path.replaceAll("/", "\\") : path;
}

export function sameNativeLinkFile(a: string, b: string) {
  const first = absoluteParts(a), second = absoluteParts(b);
  const key = (path: ReturnType<typeof absoluteParts>) => {
    const value = path.root + path.parts.join("/");
    return path.windows ? value.toLowerCase() : value;
  };
  return key(first) === key(second);
}

export function relativeNativeLink(source: string, target: string) {
  const from = absoluteParts(source), to = absoluteParts(target);
  const equal = from.windows ? (a: string, b: string) => a.toLowerCase() === b.toLowerCase() : (a: string, b: string) => a === b;
  if (from.windows !== to.windows || !equal(from.root, to.root))
    throw new Error("Escolha um destino no mesmo disco ou compartilhamento da memória.");
  return relativeParts(from.parts, to.parts, equal);
}

export function replacementFileName(path: string, name: string) {
  if (/[\\/]/.test(name)) throw new Error("Escolha um arquivo .mathstruct.");
  return worksheetLinkPath([...path.split("/").slice(0, -1), name].join("/"));
}

export function copyAnchorName(name: string, reserved: Set<string>) {
  if (!reserved.has(name)) {
    reserved.add(name);
    return name;
  }
  let i = 1;
  while (true) {
    const suffix = i === 1 ? " (cópia)" : ` (cópia ${i})`;
    const prefix = name.slice(0, MAX_ANCHOR_NAME - suffix.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    const next = prefix + suffix;
    if (!reserved.has(next)) {
      reserved.add(next);
      return next;
    }
    i++;
  }
}

export function validInlineText(value: string) {
  return !!value.trim() && value.length <= MAX_LINK_LABEL && !/[\r\n\u2028\u2029]/.test(value);
}

export function inlineLinks(text: string, links: readonly NavigationLink[]) {
  const placed: { start: number; end: number; link: NavigationLink }[] = [];
  for (const link of links) {
    const fragment = link.inlineText;
    if (!fragment || !validInlineText(fragment)) continue;
    const start = text.indexOf(fragment);
    const end = start + fragment.length;
    if (start < 0 || text.indexOf(fragment, start + 1) >= 0 ||
        placed.some((p) => start < p.end && p.start < end)) continue;
    placed.push({ start, end, link });
  }
  return placed.sort((a, b) => a.start - b.start);
}
