/// <reference types="@types/google.maps" />
import { useRef } from "react";
import { MapView } from "@/components/Map";
import { MapPin } from "lucide-react";

interface LocationPickerProps {
  value: { lat: number; lng: number } | null;
  onChange: (loc: { lat: number; lng: number }) => void;
  className?: string;
  hint?: string;
  readOnly?: boolean;
}

// مكوّن اختيار الموقع الدقيق على الخريطة: النقر على الخريطة يضع marker ويحدّث القيمة
export function LocationPicker({
  value,
  onChange,
  className,
  hint,
  readOnly = false,
}: LocationPickerProps) {
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(
    null
  );

  const placeMarker = (map: google.maps.Map, pos: google.maps.LatLngLiteral) => {
    if (markerRef.current) {
      markerRef.current.position = pos;
    } else {
      markerRef.current = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: pos,
      });
    }
  };

  return (
    <div className={className}>
      <MapView
        className="h-64 rounded-lg border"
        initialCenter={value ?? { lat: 26.2285, lng: 50.586 }}
        initialZoom={value ? 15 : 11}
        onMapReady={map => {
          mapRef.current = map;
          if (value) placeMarker(map, value);
          // إصلاح مشكلة الخرائط داخل عناصر تظهر شرطياً: إعادة قياس الخريطة بعد التهيئة
          setTimeout(() => {
            google.maps.event.trigger(map, "resize");
            map.setCenter(value ?? { lat: 26.2285, lng: 50.586 });
          }, 0);
          if (readOnly) return;
          map.addListener("click", (e: google.maps.MapMouseEvent) => {
            if (!e.latLng) return;
            const pos = { lat: e.latLng.lat(), lng: e.latLng.lng() };
            placeMarker(map, pos);
            onChange(pos);
          });
        }}
      />
      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin className="h-3.5 w-3.5 shrink-0" />
        {value ? (
          <span dir="ltr">
            {value.lat.toFixed(6)}, {value.lng.toFixed(6)}
          </span>
        ) : (
          <span>{hint}</span>
        )}
      </div>
    </div>
  );
}
