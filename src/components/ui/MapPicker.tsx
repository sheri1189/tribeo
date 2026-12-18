import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { SearchField } from './SearchField';
import { Text } from './Text';

export type MapCoords = { latitude: number; longitude: number };

export type MapPickerProps = {
  visible: boolean;
  initial?: MapCoords | null;
  title?: string;
  onClose: () => void;
  onConfirm: (coords: MapCoords) => void;
  testID?: string;
};

type SearchHit = { place_id: number; display_name: string; lat: string; lon: string };

const DEFAULT_COORDS: MapCoords = { latitude: 30.2672, longitude: -97.7431 };
const TILE_PX = 256;
const MIN_ZOOM = 4;
const MAX_ZOOM = 17;

const clampLat = (lat: number) => Math.max(-85.0511, Math.min(85.0511, lat));
const wrapLng = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

function worldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_PX * 2 ** zoom;
  const x = ((wrapLng(lng) + 180) / 360) * scale;
  const rad = (clampLat(lat) * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
  return { x, y };
}

function unprojectPx(x: number, y: number, zoom: number): MapCoords {
  const scale = TILE_PX * 2 ** zoom;
  const lng = wrapLng((x / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
}

export function fuzzCoords(coords: MapCoords): MapCoords {
  return {
    latitude: Number(coords.latitude.toFixed(2)),
    longitude: Number(coords.longitude.toFixed(2)),
  };
}

export function MapPicker({ visible, initial, title, onClose, onConfirm, testID = 'map-picker' }: MapPickerProps) {
  const [coords, setCoords] = useState<MapCoords>(initial ?? DEFAULT_COORDS);
  const [zoom, setZoom] = useState(14);
  const [size, setSize] = useState({ width: 320, height: 280 });
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const latest = useRef({ coords, zoom, size });
  latest.current = { coords, zoom, size };

  useEffect(() => {
    if (visible) {
      setCoords(initial ?? DEFAULT_COORDS);
      setHits([]);
    }
  }, [visible, initial]);

  const searchPlace = async (query: string) => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(q)}`,
        { headers: { 'User-Agent': 'TribeoApp/2.0' } },
      );
      if (res.ok) {
        const data = (await res.json()) as SearchHit[];
        setHits(Array.isArray(data) ? data : []);
      }
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  };

  const locateMe = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      });
      setZoom(15);
      haptics.success();
    } catch {
      haptics.warning();
    } finally {
      setLocating(false);
    }
  };

  const dragStart = useRef<MapCoords>(coords);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragStart.current = latest.current.coords;
        },
        onPanResponderMove: (_e, g) => {
          const { zoom: z } = latest.current;
          const p = worldPx(dragStart.current.latitude, dragStart.current.longitude, z);
          setCoords(unprojectPx(p.x - g.dx, p.y - g.dy, z));
        },
        onPanResponderRelease: (e, g) => {
          if (Math.abs(g.dx) < 5 && Math.abs(g.dy) < 5) {
            const { coords: c, zoom: z, size: s } = latest.current;
            const center = worldPx(c.latitude, c.longitude, z);
            const tapX = center.x + (e.nativeEvent.locationX - s.width / 2);
            const tapY = center.y + (e.nativeEvent.locationY - s.height / 2);
            setCoords(unprojectPx(tapX, tapY, z));
            haptics.select();
          }
        },
      }),
    [],
  );

  const centerPx = worldPx(coords.latitude, coords.longitude, zoom);
  const maxTiles = 2 ** zoom;
  const cxTile = Math.floor(centerPx.x / TILE_PX);
  const cyTile = Math.floor(centerPx.y / TILE_PX);
  const offsetX = size.width / 2 - (centerPx.x - cxTile * TILE_PX);
  const offsetY = size.height / 2 - (centerPx.y - cyTile * TILE_PX);

  const tiles: { key: string; uri: string; left: number; top: number }[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const tx = (((cxTile + dx) % maxTiles) + maxTiles) % maxTiles;
      const ty = cyTile + dy;
      if (ty < 0 || ty >= maxTiles) continue;
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        uri: `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
        left: offsetX + dx * TILE_PX,
        top: offsetY + dy * TILE_PX,
      });
    }
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title ?? t('map.title')} maxHeight={0.88} testID={testID}>
      <View style={styles.container}>
        <SearchField
          placeholder={t('map.searchPlaceholder')}
          onSearch={(q) => void searchPlace(q)}
          testID={`${testID}-search`}
        />
        {searching ? (
          <Text variant="caption" color="textMuted">
            {t('common.loading')}
          </Text>
        ) : null}
        {hits.length > 0 ? (
          <View style={styles.hits}>
            {hits.map((h) => (
              <Pressable
                key={h.place_id}
                style={styles.hit}
                onPress={() => {
                  setCoords({ latitude: Number(h.lat), longitude: Number(h.lon) });
                  setZoom(14);
                  setHits([]);
                  haptics.select();
                }}
              >
                <Icon name="city" size={16} color="primary" />
                <Text variant="caption" color="textPrimary" numberOfLines={1} style={styles.hitText}>
                  {h.display_name}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View
          style={styles.mapBox}
          onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
          {...pan.panHandlers}
          testID={`${testID}-canvas`}
        >
          {tiles.map((tile) => (
            <Image
              key={tile.key}
              source={{ uri: tile.uri }}
              style={[styles.tile, { left: tile.left, top: tile.top }]}
              contentFit="fill"
            />
          ))}
          <View pointerEvents="none" style={styles.pinWrap}>
            <View style={styles.pinShadow} />
            <View style={styles.pin}>
              <Icon name="city" size={20} color="textOnPrimary" />
            </View>
          </View>
          <View style={styles.zoomBar}>
            <IconButton
              icon="plus"
              label={t('map.zoomIn')}
              filled
              onPress={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
              testID={`${testID}-zoom-in`}
            />
            <IconButton
              icon="close"
              label={t('map.zoomOut')}
              filled
              onPress={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
              testID={`${testID}-zoom-out`}
            />
          </View>
        </View>

        <Text variant="caption" color="textMuted">
          {t('map.hint', { lat: coords.latitude.toFixed(4), lng: coords.longitude.toFixed(4) })}
        </Text>

        <Button
          title={t('onboarding.location.useCurrent')}
          leadingIcon="directions"
          variant="secondary"
          size="md"
          loading={locating}
          onPress={() => void locateMe()}
          testID={`${testID}-gps`}
        />
        <Button
          title={t('map.confirmPin')}
          leadingIcon="check"
          onPress={() => onConfirm(coords)}
          testID={`${testID}-confirm`}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  hits: { backgroundColor: colors.surfaceRaised, borderRadius: radius.input, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  hitText: { flex: 1 },
  mapBox: { height: 260, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  tile: { position: 'absolute', width: TILE_PX, height: TILE_PX },
  pinWrap: { position: 'absolute', top: '50%', left: '50%', marginLeft: -18, marginTop: -36, alignItems: 'center' },
  pin: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.textOnPrimary },
  pinShadow: { position: 'absolute', bottom: -4, width: 12, height: 6, borderRadius: 6, backgroundColor: colors.overlay },
  zoomBar: { position: 'absolute', right: 10, bottom: 10, gap: 6 },
});
