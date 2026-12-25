/** Where each storey sits on a photo of the house, in the photo's own pixels, for the home page's floor picker. */
export interface PhotoFloor {
  /** outline of the storey */
  outline: [number, number][];
  /** the window or door the camera flies towards */
  entry: [number, number];
  /** wide picture of the inside; storeys without one open in the plan's 3D walk-through */
  interior?: string;
}
export interface FloorPhoto { width: number; height: number; floors: PhotoFloor[] }

const PHOTOS: Record<string, FloorPhoto> = {
  "/images/built-roiet-modern.jpg": {
    width: 1376,
    height: 768,
    floors: [
      { outline: [[404, 398], [766, 398], [772, 418], [1040, 418], [1040, 516], [925, 520], [780, 520], [640, 532], [404, 520]], entry: [682, 460], interior: "/images/interior-360.jpg" },
      { outline: [[404, 224], [511, 140], [620, 226], [620, 254], [992, 254], [992, 376], [764, 376], [760, 392], [404, 392]], entry: [518, 320] },
    ],
  },
};

export const floorPhoto = (image: string): FloorPhoto | null => PHOTOS[image] ?? null;
