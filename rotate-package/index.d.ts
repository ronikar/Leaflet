import { MapOptions } from 'leaflet';

export as namespace L;

export * from 'leaflet';

declare module 'leaflet' {
    interface MapOptions {
        rotate?: boolean;
    }

    interface Map {
        getCircumscribedBounds(): LatLngBounds;
        getBearing(): number;
        setBearing(theta: number): void;
    }

    interface Point {
        rotate(theta: number): Point;
        rotateFrom(theta: number, pivot: Point): Point;
    }
}

export interface RotatingMapOptions extends MapOptions {}

declare global {
    namespace L {
        type RotatingMapOptions = MapOptions;
    }
}
