import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import {
  extractAddressCoords,
  splitAddressAndMapsUrl,
  STORE_COORDS,
  TASHKENT_CENTER_COORDS,
} from '../utils/format';

interface LatLng {
  lat: number;
  lng: number;
}

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  street?: string;
  house_number?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  district?: string;
  city?: string;
  town?: string;
  village?: string;
}

interface NominatimResult {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  address?: NominatimAddress;
}

interface LocationPickerModalProps {
  lang: Language;
  isOpen: boolean;
  initialAddress?: string;
  onConfirm: (formattedAddress: string) => void;
  onClose: () => void;
}

function formatNominatimLabel(res: NominatimResult): string {
  const addr = res.address;
  if (!addr) {
    return res.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ');
  }

  const streetPart = [addr.road || addr.pedestrian || addr.street || res.name, addr.house_number]
    .filter(Boolean)
    .join(' ')
    .trim();
  const areaPart =
    addr.neighbourhood || addr.quarter || addr.suburb || addr.city_district || addr.district || '';
  const cityPart = addr.city || addr.town || addr.village || '';

  const parts = [streetPart, areaPart, cityPart].filter(Boolean);
  if (parts.length > 0) {
    return Array.from(new Set(parts)).join(', ');
  }
  return res.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ');
}

function createPinIcon(variant: 'delivery' | 'store'): L.DivIcon {
  const fill = variant === 'delivery' ? '#e11d48' : '#18181b';
  const stroke = variant === 'delivery' ? '#9f1239' : '#09090b';
  const size = variant === 'delivery' ? 36 : 28;
  const anchorY = size;

  const html = `
    <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.32));">
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill}" stroke="${stroke}" stroke-width="1.5">
        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
        <circle cx="12" cy="9" r="3" fill="#ffffff" stroke="none"/>
      </svg>
    </div>
  `;

  return L.divIcon({
    className: '',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, anchorY],
    popupAnchor: [0, -anchorY],
  });
}

export function LocationPickerModal({
  lang,
  isOpen,
  initialAddress = '',
  onConfirm,
  onClose,
}: LocationPickerModalProps) {
  const t = TRANSLATIONS[lang];

  const parsedInitial = splitAddressAndMapsUrl(initialAddress);
  const initialCoords = extractAddressCoords(initialAddress) ?? TASHKENT_CENTER_COORDS;
  const hasSavedCoords = extractAddressCoords(initialAddress) !== null;

  const [coords, setCoords] = useState<LatLng>(initialCoords);
  const [resolvedAddress, setResolvedAddress] = useState<string>(
    parsedInitial.mapsUrl ? parsedInitial.displayAddress : '',
  );
  const [landmarkNote, setLandmarkNote] = useState<string>('');
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const deliveryMarkerRef = useRef<L.Marker | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);

  const reverseGeocode = useCallback(
    async (target: LatLng) => {
      reverseAbortRef.current?.abort();
      const controller = new AbortController();
      reverseAbortRef.current = controller;

      setIsResolving(true);
      try {
        const url = new URL('https://nominatim.openstreetmap.org/reverse');
        url.searchParams.set('format', 'jsonv2');
        url.searchParams.set('lat', String(target.lat));
        url.searchParams.set('lon', String(target.lng));
        url.searchParams.set('zoom', '18');
        url.searchParams.set('addressdetails', '1');
        url.searchParams.set('accept-language', `${lang},ru,uz,en`);

        const response = await fetch(url.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = (await response.json()) as NominatimResult;
        const formatted = formatNominatimLabel(data);
        setResolvedAddress(
          formatted || `${target.lat.toFixed(5)}, ${target.lng.toFixed(5)}`,
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setResolvedAddress(`${target.lat.toFixed(5)}, ${target.lng.toFixed(5)}`);
      } finally {
        if (!controller.signal.aborted) {
          setIsResolving(false);
        }
      }
    },
    [lang],
  );

  const moveDeliveryPin = useCallback(
    (next: LatLng, zoomLevel?: number, shouldReverse = true) => {
      setGeoError('');
      setCoords(next);
      const map = mapInstanceRef.current;
      const marker = deliveryMarkerRef.current;
      if (marker) {
        marker.setLatLng([next.lat, next.lng]);
      }
      if (map) {
        const targetZoom = zoomLevel ?? Math.max(map.getZoom(), 15);
        map.setView([next.lat, next.lng], targetZoom, { animate: true });
      }
      if (shouldReverse) {
        void reverseGeocode(next);
      }
    },
    [reverseGeocode],
  );

  // Reset modal draft state whenever opened
  useEffect(() => {
    if (!isOpen) return;
    const parsed = splitAddressAndMapsUrl(initialAddress);
    const startCoords = extractAddressCoords(initialAddress) ?? TASHKENT_CENTER_COORDS;
    setCoords(startCoords);
    setResolvedAddress(parsed.mapsUrl ? parsed.displayAddress : '');
    setLandmarkNote('');
    setSearchQuery('');
    setSuggestions([]);
    setGeoError('');
  }, [isOpen, initialAddress]);

  // Initialize Leaflet OpenStreetMap when modal opens
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const container = mapContainerRef.current;
    const startCoords = extractAddressCoords(initialAddress) ?? TASHKENT_CENTER_COORDS;
    const startZoom = extractAddressCoords(initialAddress) ? 16 : 12;

    const map = L.map(container, {
      center: [startCoords.lat, startCoords.lng],
      zoom: startZoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    // Pickup store reference marker
    const storeMarker = L.marker([STORE_COORDS.lat, STORE_COORDS.lng], {
      icon: createPinIcon('store'),
      interactive: true,
    }).addTo(map);
    storeMarker.bindPopup(t.mapPicker.storeMarkerTitle);

    // Customer draggable delivery marker
    const deliveryMarker = L.marker([startCoords.lat, startCoords.lng], {
      icon: createPinIcon('delivery'),
      draggable: true,
    }).addTo(map);

    deliveryMarker.on('dragend', () => {
      const pos = deliveryMarker.getLatLng();
      moveDeliveryPin({ lat: pos.lat, lng: pos.lng });
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      moveDeliveryPin({ lat: ev.latlng.lat, lng: ev.latlng.lng });
    });

    mapInstanceRef.current = map;
    deliveryMarkerRef.current = deliveryMarker;

    // Ensure Leaflet measures container correctly after modal animation frame
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    if (!hasSavedCoords) {
      void reverseGeocode(startCoords);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      reverseAbortRef.current?.abort();
      map.remove();
      mapInstanceRef.current = null;
      deliveryMarkerRef.current = null;
    };
    // Intentionally initialize once per modal open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Debounced Nominatim address search biased toward Tashkent / Uzbekistan
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = window.setTimeout(async () => {
      try {
        const url = new URL('https://nominatim.openstreetmap.org/search');
        url.searchParams.set('format', 'jsonv2');
        url.searchParams.set('q', trimmed);
        url.searchParams.set('countrycodes', 'uz');
        // Viewbox around Tashkent to prioritize Tashkent streets & landmarks
        url.searchParams.set('viewbox', '69.05,41.45,69.45,41.15');
        url.searchParams.set('bounded', '0');
        url.searchParams.set('limit', '6');
        url.searchParams.set('addressdetails', '1');
        url.searchParams.set('accept-language', `${lang},ru,uz,en`);

        const response = await fetch(url.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const results = (await response.json()) as NominatimResult[];
        if (!controller.signal.aborted) {
          setSuggestions(Array.isArray(results) ? results : []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [isOpen, searchQuery, lang]);

  if (!isOpen) return null;

  const handleSelectSuggestion = (item: NominatimResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

    const cleanLabel = formatNominatimLabel(item) || item.display_name;
    setResolvedAddress(cleanLabel.slice(0, 180));
    setSearchQuery('');
    setSuggestions([]);
    moveDeliveryPin({ lat, lng }, 16, false);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoError(t.mapPicker.locationDeniedError);
      return;
    }
    setGeoError('');
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        if (Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
          moveDeliveryPin({ lat: latitude, lng: longitude }, 16, true);
        }
      },
      () => {
        setIsLocating(false);
        setGeoError(t.mapPicker.locationDeniedError);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 },
    );
  };

  const handleConfirm = () => {
    const latFixed = coords.lat.toFixed(6);
    const lngFixed = coords.lng.toFixed(6);
    const baseText =
      resolvedAddress.trim() || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    const note = landmarkNote.trim();
    const withNote = note ? `${baseText} (${note})` : baseText;
    const osmUrl = `https://www.openstreetmap.org/?mlat=${latFixed}&mlon=${lngFixed}#map=17/${latFixed}/${lngFixed}`;
    onConfirm(`${withNote} — ${osmUrl}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-zinc-950/55 backdrop-blur-xs mg-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-picker-title"
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto mg-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-5 h-5 text-rose-600 shrink-0" />
            <h2
              id="location-picker-title"
              className="font-display text-lg sm:text-xl font-bold text-zinc-950 truncate"
            >
              {t.mapPicker.modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.sizeGuide.close}
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nominatim Search + GPS */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              maxLength={150}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value.slice(0, 150))}
              placeholder={t.mapPicker.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50 focus:bg-white focus:border-zinc-900 focus:outline-none text-sm transition-colors"
            />
            {(suggestions.length > 0 || isSearching) && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-[1000] bg-white border border-zinc-200 rounded-xl shadow-xl overflow-hidden max-h-56 overflow-y-auto">
                {isSearching && suggestions.length === 0 ? (
                  <div className="px-3.5 py-2.5 text-xs text-zinc-500">
                    {t.mapPicker.resolvingAddress}
                  </div>
                ) : (
                  suggestions.map((item) => (
                    <button
                      key={item.place_id}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full px-3.5 py-2.5 text-left text-xs text-zinc-800 hover:bg-rose-50/70 hover:text-rose-700 border-b border-zinc-100 last:border-b-0 flex items-start gap-2 transition-colors cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 truncate">
                          {formatNominatimLabel(item)}
                        </div>
                        <div className="text-[11px] text-zinc-500 line-clamp-1">
                          {item.display_name}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isLocating}
            className="px-3.5 py-2.5 rounded-xl border border-zinc-200 hover:border-rose-400 hover:bg-rose-50/50 text-xs font-semibold text-zinc-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className={`w-4 h-4 text-rose-600 ${isLocating ? 'animate-pulse' : ''}`} />
            <span>{isLocating ? t.mapPicker.locatingBtn : t.mapPicker.useMyLocationBtn}</span>
          </button>
        </div>

        {geoError && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            {geoError}
          </p>
        )}

        {/* Leaflet OpenStreetMap Container */}
        <div className="relative w-full h-[270px] sm:h-[320px] rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-100">
          <div ref={mapContainerRef} className="w-full h-full z-0" />
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-12 z-[400]">
            <span className="inline-block max-w-full px-2.5 py-1 rounded-lg bg-white/95 backdrop-blur-xs border border-zinc-200 shadow-xs text-[11px] font-medium text-zinc-700 truncate">
              {t.mapPicker.tapMapHint}
            </span>
          </div>
        </div>

        {/* Selected Address & Landmark */}
        <div className="space-y-3 bg-zinc-50 border border-zinc-200 rounded-xl p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {t.mapPicker.selectedAddressLabel}
              </div>
              <div className="text-sm font-semibold text-zinc-950 leading-snug">
                {isResolving ? t.mapPicker.resolvingAddress : resolvedAddress || '—'}
              </div>
            </div>
            <span className="text-[10px] font-mono text-zinc-500 tabular-nums shrink-0 pt-0.5">
              {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
            </span>
          </div>

          <div>
            <label
              htmlFor="map-picker-landmark"
              className="block text-xs font-semibold text-zinc-700 mb-1"
            >
              {t.mapPicker.landmarkLabel}
            </label>
            <input
              id="map-picker-landmark"
              type="text"
              maxLength={120}
              value={landmarkNote}
              onChange={(e) => setLandmarkNote(e.target.value.slice(0, 120))}
              placeholder={t.mapPicker.landmarkPlaceholder}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 bg-white text-sm focus:border-zinc-900 focus:outline-none"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-zinc-200 hover:border-zinc-400 text-xs sm:text-sm font-semibold text-zinc-700 transition-colors cursor-pointer"
          >
            {t.admin.cancelBtn}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{t.mapPicker.confirmLocationBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
