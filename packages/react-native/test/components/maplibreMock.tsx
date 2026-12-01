// `@maplibre/maplibre-react-native` under Jest: its components as plain views that keep their last
// props where a test reads them (`mapMock`), so a test sees the GeoJSON the layers get and fires the
// presses and camera reports a device would. The camera's moves are recorded and reported back as
// the native view does (`onRegionDidChange`), and the map says its style loaded once mounted.
import { forwardRef, type ReactNode, useEffect, useImperativeHandle } from "react";
import { View } from "react-native";

type Props = Record<string, unknown> & { children?: ReactNode };
type Stop = { center?: [number, number]; zoom?: number; duration?: number };

export const mapMock = {
  map: null as Props | null,
  camera: null as Props | null,
  images: null as Props | null,
  sources: {} as Record<string, Props>,
  layers: {} as Record<string, Props>,
  moves: [] as { kind: string; stop: Stop }[],
  reset() {
    this.map = null;
    this.camera = null;
    this.images = null;
    this.sources = {};
    this.layers = {};
    this.moves = [];
  },
  /** The camera reports where it is, as the native map does after a move or a pan. */
  report(center: [number, number], zoom: number) {
    const fire = this.map?.onRegionDidChange as ((e: unknown) => void) | undefined;
    fire?.({
      nativeEvent: { center, zoom, bearing: 0, pitch: 0, animated: false, userInteraction: true },
    });
  },
};

function MapMock(props: Props) {
  mapMock.map = props;
  const loaded = props.onDidFinishLoadingMap as (() => void) | undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the style loads once.
  useEffect(() => {
    loaded?.();
  }, []);
  return <View testID={props.testID as string}>{props.children}</View>;
}

export { MapMock as Map };

export const Camera = forwardRef<unknown, Props>(function Camera(props, ref) {
  mapMock.camera = props;
  useImperativeHandle(ref, () => {
    const move = (kind: string) => (stop: Stop) => {
      mapMock.moves.push({ kind, stop });
      if (stop.center && stop.zoom !== undefined) mapMock.report(stop.center, stop.zoom);
    };
    return {
      jumpTo: move("jumpTo"),
      easeTo: move("easeTo"),
      flyTo: move("flyTo"),
      fitBounds: move("fitBounds"),
      zoomTo: move("zoomTo"),
      setStop: async () => {},
    };
  });
  return null;
});

export function Images(props: Props) {
  mapMock.images = props;
  return null;
}

export function GeoJSONSource(props: Props) {
  mapMock.sources[props.id as string] = props;
  return <View testID={`source-${props.id as string}`}>{props.children}</View>;
}

export function Layer(props: Props) {
  mapMock.layers[props.id as string] = props;
  return null;
}
