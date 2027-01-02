import L from "leaflet";
import "leaflet/dist/leaflet.css";

/**
 * خريطة OpenStreetMap بلا مفتاح. تنفّذ الجزء المستخدم في صفحاتنا من واجهة google.maps
 * فوق Leaflet، فتعمل الصفحات نفسها مع Google حين يوجد VITE_GOOGLE_MAPS_API_KEY وبدونه.
 * ما لا توفره (حساب الطريق عبر DirectionsService) غير معرّف، والصفحات تتحقق من وجوده.
 */
const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

type Point = { lat: number; lng: number };
type Listener = { remove: () => void };
const LEAFLET_EVENT: Record<string, string> = { idle: "moveend", bounds_changed: "moveend", zoom_changed: "zoomend" };

class Bounds {
  value = L.latLngBounds([]);
  extend(point: Point) {
    this.value.extend(point);
    return this;
  }
  isEmpty() {
    return !this.value.isValid();
  }
}

class OsmMap {
  leaflet: L.Map;
  /** الصفحة قد تحتفظ بالخريطة بعد إغلاقها (تبديل تبويب)، فتُتجاهل أوامرها حينها. */
  closed = false;
  private observer: ResizeObserver;
  constructor(element: HTMLElement, options: { center: Point; zoom: number }) {
    // الخريطة يسارية الاتجاه دائماً، وطبقاتها معزولة حتى لا تعلو النوافذ والقوائم.
    element.dir = "ltr";
    element.style.isolation = "isolate";
    // يركّز Leaflet على الخريطة عند الضغط؛ بلا هذا تقفز الصفحة وتضيع النقرة.
    const focus = element.focus.bind(element);
    element.focus = () => focus({ preventScroll: true });
    this.leaflet = L.map(element, { center: options.center, zoom: options.zoom });
    this.leaflet.attributionControl.setPrefix(false);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(this.leaflet);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(element);
  }
  setCenter(point: Point) {
    if (!this.closed) this.leaflet.setView(point, this.leaflet.getZoom(), { animate: false });
  }
  panTo(point: Point) {
    if (!this.closed) this.leaflet.panTo(point);
  }
  getZoom() {
    return this.leaflet.getZoom();
  }
  setZoom(zoom: number) {
    if (!this.closed) this.leaflet.setZoom(zoom, { animate: false });
  }
  fitBounds(bounds: Bounds, padding = 0) {
    if (!this.closed && !bounds.isEmpty()) this.leaflet.fitBounds(bounds.value, { padding: [padding, padding], maxZoom: 17, animate: false });
  }
  addListener(name: string, handler: (event: unknown) => void): Listener {
    const listener = (event: L.LeafletEvent) => {
      const point = (event as L.LeafletMouseEvent).latlng;
      handler(point ? { latLng: { lat: () => point.lat, lng: () => point.lng } } : event);
    };
    const type = LEAFLET_EVENT[name] ?? name;
    this.leaflet.on(type, listener);
    return { remove: () => void this.leaflet.off(type, listener) };
  }
  resize() {
    if (!this.closed) this.leaflet.invalidateSize({ pan: false });
  }
  destroy() {
    this.closed = true;
    this.observer.disconnect();
    this.leaflet.remove();
  }
}

/** علامة بمحتوى HTML؛ anchor يحدد نقطة ارتكازها على الموقع. */
class BaseMarker {
  protected layer: L.Marker;
  private owner: OsmMap | null = null;
  constructor(options: { map?: OsmMap | null; position: Point; title?: string; zIndex?: number }, content: HTMLElement, anchor: "bottom" | "center") {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = `position:absolute;width:max-content;transform:translate(-50%,${anchor === "bottom" ? "-100%" : "-50%"})`;
    if (options.title) wrapper.title = options.title;
    wrapper.append(content);
    this.layer = L.marker(options.position, { icon: L.divIcon({ className: "", html: wrapper, iconSize: [0, 0] }), zIndexOffset: options.zIndex ?? 0, keyboard: false });
    this.attach(options.map ?? null);
  }
  protected attach(map: OsmMap | null) {
    this.owner = map;
    if (map && !map.closed) this.layer.addTo(map.leaflet);
    else this.layer.remove();
  }
  get map() {
    return this.owner;
  }
  set map(map: OsmMap | null) {
    this.attach(map);
  }
  get position(): Point {
    return this.layer.getLatLng();
  }
  set position(point: Point) {
    this.layer.setLatLng(point);
  }
  addListener(name: string, handler: () => void): Listener {
    this.layer.on(name, handler);
    return { remove: () => void this.layer.off(name, handler) };
  }
}

function defaultPin() {
  const pin = document.createElement("div");
  pin.innerHTML = '<svg width="30" height="40" viewBox="0 0 30 40" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))"><path d="M15 1a14 14 0 0 0-14 14c0 10 14 24 14 24s14-14 14-24A14 14 0 0 0 15 1Z" fill="#dc2626" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="#fff"/></svg>';
  return pin;
}

class AdvancedMarkerElement extends BaseMarker {
  readonly content: HTMLElement;
  constructor(options: { map?: OsmMap | null; position: Point; title?: string; zIndex?: number; content?: HTMLElement }) {
    const content = options.content ?? defaultPin();
    super(options, content, "bottom");
    this.content = content;
  }
}

class Marker extends BaseMarker {
  constructor(options: { map?: OsmMap | null; position: Point; title?: string; label?: { text: string; fontSize?: string }; icon?: { scale: number; fillColor: string; fillOpacity?: number; strokeColor?: string; strokeWeight?: number } }) {
    const dot = document.createElement("div");
    const icon = options.icon;
    const size = (icon?.scale ?? 12) * 2;
    dot.textContent = options.label?.text ?? "";
    Object.assign(dot.style, {
      width: `${size}px`, height: `${size}px`, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "50%", cursor: "pointer", lineHeight: "1",
      fontSize: options.label?.fontSize ?? "14px", background: icon?.fillColor ?? "#2563eb", opacity: String(icon?.fillOpacity ?? 1), border: `${icon?.strokeWeight ?? 0}px solid ${icon?.strokeColor ?? "transparent"}`,
    });
    super(options, dot, "center");
  }
  setMap(map: OsmMap | null) {
    this.attach(map);
  }
}

class InfoWindow {
  private popup = L.popup({ offset: [0, -18], maxWidth: 320 });
  setContent(content: string | HTMLElement) {
    this.popup.setContent(content);
  }
  open({ map, anchor }: { map: OsmMap; anchor: BaseMarker }) {
    if (!map.closed) this.popup.setLatLng(anchor.position).openOn(map.leaflet);
  }
  close() {
    this.popup.close();
  }
}

class Polyline {
  private line: L.Polyline;
  constructor(options: { map?: OsmMap | null; path: Point[]; strokeColor?: string; strokeOpacity?: number; strokeWeight?: number }) {
    this.line = L.polyline(options.path, { color: options.strokeColor, opacity: options.strokeOpacity, weight: options.strokeWeight });
    this.setMap(options.map ?? null);
  }
  setMap(map: OsmMap | null) {
    if (map && !map.closed) this.line.addTo(map.leaflet);
    else this.line.remove();
  }
}

export const osmMaps = {
  Map: OsmMap,
  LatLngBounds: Bounds,
  Marker,
  InfoWindow,
  Polyline,
  marker: { AdvancedMarkerElement },
  SymbolPath: { CIRCLE: 0, FORWARD_CLOSED_ARROW: 1 },
  event: {
    trigger: (map: OsmMap, name: string) => {
      if (name === "resize") map.resize();
    },
    // Leaflet يحرّك الخريطة فوراً بينما Google لاحقاً، فنستدعي المعالج بعد انتهاء الحركة الحالية.
    addListenerOnce: (_map: OsmMap, _name: string, handler: () => void): Listener => {
      const timer = setTimeout(handler, 0);
      return { remove: () => clearTimeout(timer) };
    },
    removeListener: (listener: Listener) => listener.remove(),
  },
};
