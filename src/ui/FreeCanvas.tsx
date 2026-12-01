import {
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import {
  blockHeight,
  clamp,
  type Block,
  type Point,
  type Sheet,
} from "../core/model";
import { PrintLimits } from "./PrintLimits";
import { RegionLayer, type RegionProps } from "./Paper";
import {
  fitCamera,
  GUTTER,
  MIN_ZOOM,
  SCROLL_WINDOW,
  scrollOrigin,
  zoomStep,
  zoomOrigin,
  type Bounds,
  type Camera,
} from "./viewport";

export type ZoomCommand = "in" | "out" | "actual";

export interface FreeCanvasHandle {
  camera(): Camera;
  restore(camera: Camera): void;
  insertionPoint(): Point;
  reveal(point: Point): void;
  zoom(command: ZoomCommand): void;
  fit(): void;
  returnToSelection(): void;
}

const MARGIN = 512;
const HOME = { x: -GUTTER, y: -GUTTER };
type Pan = { id: number; client: Point; start: Camera };

export function FreeCanvas({
  ref,
  blocks,
  outlines,
  hand,
  scale = 1,
  onScaleChange,
  printPages,
  onBreakMove,
  ...actions
}: RegionProps & {
  printPages?: readonly Sheet[];
  onBreakMove: (id: string, y: number) => void;
  ref: Ref<FreeCanvasHandle>;
  blocks: readonly Block[];
  outlines: boolean;
  hand: boolean;
  onScaleChange: (value: number) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const [origin, setOrigin] = useState(HOME);
  const [destination, setDestination] = useState<Point | null>(null);
  const pending = useRef<Camera | null>(null);
  const beforeFit = useRef<number | null>(null);
  const refine = useRef<"fit" | Block | null>(null);
  const [focused, setFocused] = useState<string>();
  const pan = useRef<Pan | null>(null);
  const regionGesture = useRef<number | null>(null);
  const [panning, setPanning] = useState(false);
  const suppressClick = useRef(false);
  const layout = useMemo(() => {
    const bounds: Bounds = {
      left: Infinity,
      top: Infinity,
      right: 0,
      bottom: 0,
    };
    const byId = new Map<string, Block>();
    const regions = blocks.map((block) => {
      byId.set(block.id, block);
      const right = block.x + block.w,
        bottom = block.y + blockHeight(block, actions.styles);
      bounds.left = Math.min(bounds.left, block.x);
      bounds.top = Math.min(bounds.top, block.y);
      bounds.right = Math.max(bounds.right, right);
      bounds.bottom = Math.max(bounds.bottom, bottom);
      return { block, right, bottom };
    });
    return { bounds, regions, byId };
  }, [blocks, actions.styles]);
  const left = origin.x + view.x / scale,
    top = origin.y + view.y / scale;
  const right = left + view.w / scale,
    bottom = top + view.h / scale;
  const overscan = MARGIN / scale;

  function extent(
    end: number,
    offset: number,
    scroll: number,
    viewport: number,
    target = offset,
  ) {
    const pixels = Math.max(
      (end - offset) * scale,
      scroll + viewport,
      (target - offset) * scale + viewport,
    );
    return Math.min(
      SCROLL_WINDOW,
      Math.ceil(pixels / MARGIN) * MARGIN + MARGIN,
    );
  }
  const width = extent(
    Math.max(
      layout.bounds.right,
      ...(printPages?.map((p) => p.geometry.width - p.geometry.margins.left) ??
        []),
    ),
    origin.x,
    view.x,
    view.w,
    destination?.x,
  );
  const height = extent(
    Math.max(
      layout.bounds.bottom,
      ...(printPages?.map((p) => p.startY + p.contentHeight) ?? []),
    ),
    origin.y,
    view.y,
    view.h,
    destination?.y,
  );
  function readViewport() {
    const el = stage.current;
    if (!el) return;
    const next = {
      x: el.scrollLeft,
      y: el.scrollTop,
      w: el.clientWidth,
      h: el.clientHeight,
    };
    setView((v) =>
      v.x === next.x && v.y === next.y && v.w === next.w && v.h === next.h
        ? v
        : next,
    );
  }
  useLayoutEffect(() => {
    readViewport();
    const observer = new ResizeObserver(readViewport);
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  function camera(): Camera {
    const el = stage.current!;
    return (
      pending.current ?? {
        scale,
        corner: {
          x: origin.x + el.scrollLeft / scale,
          y: origin.y + el.scrollTop / scale,
        },
      }
    );
  }
  function goTo(corner: Point, zoom = scale, exactZoom = false) {
    const el = stage.current!;
    const next = {
      x: clamp(corner.x, -el.clientWidth / zoom, Number.MAX_SAFE_INTEGER),
      y: clamp(corner.y, -el.clientHeight / zoom, Number.MAX_SAFE_INTEGER),
    };
    pending.current = { corner: next, scale: zoom };
    setOrigin((o) => {
      const axis = exactZoom ? zoomOrigin : scrollOrigin;
      const x = axis(next.x, o.x, zoom),
        y = axis(next.y, o.y, zoom);
      return x === o.x && y === o.y ? o : { x, y };
    });
    onScaleChange(zoom);
    setDestination(next);
  }
  // Size the physical window before setting its native scroll offsets. The
  // pending camera also lets successive wheel events compose before a paint.
  useLayoutEffect(() => {
    if (!destination) return;
    stage.current!.scrollTo(
      (destination.x - origin.x) * scale,
      (destination.y - origin.y) * scale,
    );
    pending.current = null;
    readViewport();
    setDestination(null);
  }, [destination, origin.x, origin.y, scale]);

  function regionCenter(b: Block): Point {
    const el = stage.current!.querySelector<HTMLElement>(
      '[data-region="' + CSS.escape(b.id) + '"]',
    );
    const height =
      el && !el.classList.contains("overview-region")
        ? el.offsetHeight
        : blockHeight(b, actions.styles);
    return { x: b.x + b.w / 2, y: b.y + height / 2 };
  }
  function zoom(command: ZoomCommand, pointer?: Point, overviewId?: string) {
    const el = stage.current!,
      current = camera();
    if (
      pan.current ||
      regionGesture.current !== null ||
      (command === "out" && current.scale <= MIN_ZOOM)
    )
      return;
    const next =
      command === "actual"
        ? 1
        : zoomStep(current.scale, command === "in" ? 1 : -1);
    if (command === "actual") beforeFit.current = null;
    if (next === current.scale) return;
    const middle = { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    let screen =
      pointer ?? (blocks.length || actions.mark ? middle : { x: 0, y: 0 });
    let world = {
      x: current.corner.x + screen.x / current.scale,
      y: current.corner.y + screen.y / current.scale,
    };
    const marker = layout.byId.get(overviewId ?? "");
    if (marker) world = regionCenter(marker);
    if (!pointer) {
      const active = document.activeElement;
      const region =
        active && el.contains(active)
          ? active.closest<HTMLElement>("[data-region]")
          : null;
      const b = layout.byId.get(
        region?.dataset.region ?? actions.selected ?? "",
      );
      let anchor = b ? regionCenter(b) : actions.mark;
      if (
        b &&
        region &&
        active &&
        active !== region &&
        !region.classList.contains("overview-region")
      ) {
        const outer = region.getBoundingClientRect(),
          inner = active.getBoundingClientRect();
        anchor = {
          x: b.x + (inner.left - outer.left + inner.width / 2) / scale,
          y: b.y + (inner.top - outer.top + inner.height / 2) / scale,
        };
      }
      if (anchor) {
        world = anchor;
        const x = (world.x - current.corner.x) * current.scale,
          y = (world.y - current.corner.y) * current.scale;
        screen = {
          x: x >= 0 && x <= el.clientWidth ? x : middle.x,
          y: y >= 0 && y <= el.clientHeight ? y : middle.y,
        };
      }
    }
    goTo(
      { x: world.x - screen.x / next, y: world.y - screen.y / next },
      next,
      true,
    );
  }
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    if (!event.deltaY) return;
    const rect = stage.current!.getBoundingClientRect();
    const marker =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(".overview-region")
        : null;
    zoom(
      event.deltaY < 0 ? "in" : "out",
      {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      },
      marker?.dataset.region,
    );
  });
  useLayoutEffect(() => {
    const el = stage.current!;
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function fittedCamera() {
    const el = stage.current!,
      bounds = { ...layout.bounds };
    for (const region of el.querySelectorAll<HTMLElement>(
      "[data-region]:not(.overview-region)",
    )) {
      const b = layout.byId.get(region.dataset.region!)!;
      bounds.right = Math.max(bounds.right, b.x + region.scrollWidth);
      bounds.bottom = Math.max(
        bounds.bottom,
        b.y + Math.max(region.offsetHeight, region.scrollHeight),
      );
    }
    return fitCamera(bounds, el.clientWidth, el.clientHeight);
  }
  function centeredCamera(b: Block, z: number): Camera {
    const center = regionCenter(b),
      el = stage.current!;
    return {
      scale: z,
      corner: {
        x: center.x - el.clientWidth / (2 * z),
        y: center.y - el.clientHeight / (2 * z),
      },
    };
  }
  // Virtualized regions become measurable after the first camera move. Refine
  // once for wrapped notes, multi-line maths or a selection returning from an overview.
  useLayoutEffect(() => {
    if (destination || !refine.current) return;
    const command = refine.current;
    refine.current = null;
    const current = camera();
    const next =
      command === "fit"
        ? fittedCamera()
        : centeredCamera(command, current.scale);
    if (
      next.scale !== current.scale ||
      Math.abs(next.corner.x - current.corner.x) * current.scale > 0.5 ||
      Math.abs(next.corner.y - current.corner.y) * current.scale > 0.5
    )
      goTo(next.corner, next.scale);
  });

  useImperativeHandle(ref, () => ({
    camera,
    restore(value) {
      goTo(value.corner, value.scale, true);
    },
    insertionPoint() {
      const { corner } = camera();
      return {
        x: clamp(corner.x + GUTTER, 0, Number.MAX_SAFE_INTEGER),
        y: clamp(corner.y + GUTTER, 0, Number.MAX_SAFE_INTEGER),
      };
    },
    reveal(p) {
      const el = stage.current!,
        { corner, scale: z } = camera();
      const nearest = (v: number, start: number, size: number) =>
        v >= start + GUTTER && v <= start + size / z - GUTTER
          ? start
          : v - GUTTER;
      const next = {
        x: nearest(p.x, corner.x, el.clientWidth),
        y: nearest(p.y, corner.y, el.clientHeight),
      };
      if (next.x !== corner.x || next.y !== corner.y) goTo(next, z);
    },
    zoom,
    fit() {
      if (pan.current || regionGesture.current !== null) return;
      if (!blocks.length) {
        goTo(HOME, 1);
        return;
      }
      const fitted = fittedCamera();
      beforeFit.current ??= camera().scale;
      refine.current = "fit";
      goTo(fitted.corner, fitted.scale);
    },
    returnToSelection() {
      const el = stage.current!,
        b = layout.byId.get(actions.selected ?? "");
      if (!b || pan.current || regionGesture.current !== null) return;
      const current = camera().scale;
      const next = centeredCamera(
        b,
        beforeFit.current ?? (current < MIN_ZOOM ? 1 : current),
      );
      beforeFit.current = null;
      refine.current = b;
      goTo(next.corner, next.scale);
      el.querySelector<HTMLElement>(
        '[data-region="' + CSS.escape(b.id) + '"]',
      )?.focus({ preventScroll: true });
    },
  }));

  function startPan(e: ReactPointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || (e.button !== 1 && !(hand && e.button === 0))) return;
    const el = e.currentTarget,
      rect = el.getBoundingClientRect();
    if (
      e.clientX >= rect.left + el.clientWidth ||
      e.clientY >= rect.top + el.clientHeight
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    if (!actions.editing) el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    pan.current = {
      id: e.pointerId,
      client: { x: e.clientX, y: e.clientY },
      start: camera(),
    };
    suppressClick.current = true;
    setPanning(true);
  }
  function movePan(e: ReactPointerEvent<HTMLDivElement>) {
    const gesture = pan.current;
    if (!gesture || gesture.id !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const { start, client } = gesture;
    goTo(
      {
        x: start.corner.x + (client.x - e.clientX) / start.scale,
        y: start.corner.y + (client.y - e.clientY) / start.scale,
      },
      start.scale,
    );
  }
  function endPan(e: ReactPointerEvent<HTMLDivElement>) {
    if (pan.current?.id !== e.pointerId) return;
    if (e.type === "pointerup") movePan(e);
    pan.current = null;
    setPanning(false);
  }
  const visible = layout.regions
    .filter(
      (r) =>
        r.block.id === actions.selected ||
        (regionGesture.current !== null &&
          actions.selection?.includes(r.block.id)) ||
        r.block.id === focused ||
        (r.block.x <= right + overscan &&
          r.right >= left - overscan &&
          r.block.y <= bottom + overscan &&
          r.bottom >= top - overscan),
    )
    .map((r) => r.block);
  const gridStep = 8 * 2 ** Math.max(0, Math.ceil(Math.log2(4 / (8 * scale))));
  const pitch = gridStep * scale;
  return (
    <div
      className={
        "stage free-stage" +
        (hand ? " hand-tool" : "") +
        (panning ? " panning" : "")
      }
      ref={stage}
      role="region"
      aria-label="Área de cálculo livre"
      tabIndex={0}
      onPointerDownCapture={(e) => {
        suppressClick.current = false;
        startPan(e);
      }}
      onPointerMoveCapture={movePan}
      onPointerUpCapture={endPan}
      onPointerCancel={endPan}
      onGotPointerCapture={(e) => {
        if (
          (e.target as Element).matches(
            ".drag, .resize, .free-body, .layout-guide, .print-break",
          )
        )
          regionGesture.current = e.pointerId;
      }}
      onLostPointerCapture={(e) => {
        if (e.pointerId === regionGesture.current) regionGesture.current = null;
        endPan(e);
      }}
      onClickCapture={(e) => {
        if ((hand || suppressClick.current) && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDoubleClickCapture={(e) => {
        if (hand) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onKeyDown={(e) => {
        if (
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          !window.getSelection()?.isCollapsed ||
          e.defaultPrevented ||
          actions.selection?.length
        )
          return;
        const target = e.target as HTMLElement;
        if (target !== e.currentTarget && !target.matches(".block, .free-body"))
          return;
        const delta: Record<string, Point> = {
          ArrowLeft: { x: -1, y: 0 },
          ArrowRight: { x: 1, y: 0 },
          ArrowUp: { x: 0, y: -1 },
          ArrowDown: { x: 0, y: 1 },
        };
        const dir = delta[e.key];
        if (!dir) return;
        e.preventDefault();
        const { corner, scale: z } = camera(),
          step = (e.shiftKey ? 240 : 64) / z;
        goTo({ x: corner.x + dir.x * step, y: corner.y + dir.y * step }, z);
      }}
      onScroll={(e) => {
        if (pending.current) return;
        const el = e.currentTarget;
        const x = origin.x + el.scrollLeft / scale,
          y = origin.y + el.scrollTop / scale;
        if (
          scrollOrigin(x, origin.x, scale) !== origin.x ||
          scrollOrigin(y, origin.y, scale) !== origin.y
        )
          goTo({ x, y });
        else readViewport();
      }}
      onFocusCapture={(e) =>
        setFocused(
          (e.target as HTMLElement).closest<HTMLElement>("[data-region]")
            ?.dataset.region,
        )
      }
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(undefined);
      }}
    >
      <div
        className={
          "free-frame editor-paper" + (outlines ? " regions-outlined" : "")
        }
        style={{ width, height }}
      >
        <div
          className={"free-surface" + (actions.grid ? " grid" : "")}
          style={{
            backgroundColor: actions.styles?.background,
            ...(actions.grid ? {
                  backgroundSize: `${pitch}px ${pitch}px`,
                  backgroundPosition: `${-(origin.x % gridStep) * scale - pitch / 2}px ${-(origin.y % gridStep) * scale - pitch / 2}px`,
                }
              : {}),
          }}
        >
          <RegionLayer
            {...actions}
            projected
            onInsert={hand ? undefined : actions.onInsert}
            className="free-body"
            blocks={visible}
            selectionBlocks={blocks}
            layoutViewport={{ left, top, right, bottom }}
            origin={origin}
            scale={scale}
          />
          {printPages && (
            <PrintLimits
              pages={printPages}
              origin={origin}
              scale={scale}
              viewport={{ left, top, right, bottom }}
              onMove={onBreakMove}
            />
          )}
          {!blocks.length && !actions.mark && (
            <span
              className="canvas-hint"
              style={{ left: -origin.x * scale, top: -origin.y * scale }}
            >
              Clique na área e digite uma equação.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
