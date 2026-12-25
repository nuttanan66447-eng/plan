/** Where each storey sits on a photo of the house, in the photo's own pixels, for the home page's floor picker. */
export interface PhotoFloor {
  /** outline of the storey */
  outline: [number, number][];
  /** the window or door the camera flies towards */
  entry: [number, number];
  /** 360 degree picture of the inside, twice as wide as tall; storeys without one open in the plan's 3D walk-through */
  interior?: { image: string; /** width over height */ ratio: number; /** where each room is, as a share of the width */ rooms: { name: string; at: number }[] };
}
export interface FloorPhoto { width: number; height: number; floors: PhotoFloor[] }

const LIVING = {
  image: "/images/interior-360.jpg",
  ratio: 1376 / 768,
  rooms: [{ name: "ห้องนั่งเล่น", at: 0.44 }, { name: "โถงบันได", at: 0.74 }, { name: "ครัวและโต๊ะอาหาร", at: 0.97 }],
};

const PHOTOS: Record<string, FloorPhoto> = {
  "/images/built-roiet-modern.jpg": {
    width: 1376,
    height: 768,
    floors: [
      { outline: [[404, 398], [766, 398], [772, 418], [1040, 418], [1040, 516], [925, 520], [780, 520], [640, 532], [404, 520]], entry: [682, 460], interior: LIVING },
      { outline: [[404, 224], [511, 140], [620, 226], [620, 254], [992, 254], [992, 376], [764, 376], [760, 392], [404, 392]], entry: [518, 320] },
    ],
  },
};

export const floorPhoto = (image: string): FloorPhoto | null => PHOTOS[image] ?? null;
