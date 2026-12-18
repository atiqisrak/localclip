export interface Sample {
  id: number;
  title: string;
  /** seconds */
  duration: number;
  sizeMb: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export const sampleUrl = (s: Sample) => `/demo-clips/demo${s.id}.mp4`;
export const samplePoster = (s: Sample) => `/demo-clips/posters/demo${s.id}.jpg`;

const raw: Array<[string, number, number, boolean?, number?, number?]> = [
  ['Before / after UI breakdown', 40.6, 2.9],
  ['Podcaster to camera', 23.0, 2.6],
  ['Title card intro', 37.3, 4.3],
  ['Street-style skate', 5.5, 1.2],
  ['Tokyo POV', 26.2, 7.2],
  ['Cafe walk-in', 15.1, 2.1],
  ['Armchair interview', 31.6, 2.0],
  ['Sketching process', 21.6, 2.7],
  ['Sticky-note character', 6.1, 1.1, false],
  ['Cartoon desk worker', 9.0, 0.6, false, 464, 832],
  ['Reading the scroll', 8.0, 1.2],
  ["It's Psychology", 39.8, 9.4],
  ['Phone mockup spin', 40.1, 7.1],
  ['Weakness before / after', 18.6, 1.6],
  ['3D fitness objects', 12.1, 1.6],
  ['Rocket sky shot', 32.9, 10.3, true, 576, 1024],
  ['Money cave', 15.8, 4.7],
  ['Squirrel close-up', 155.5, 35.8],
  ['Embarrassed, captioned', 16.6, 3.5],
];

export const SAMPLES: Sample[] = raw.map(([title, duration, sizeMb, hasAudio = true, w = 720, h = 1280], i) => ({
  id: i + 1,
  title,
  duration,
  sizeMb,
  width: w,
  height: h,
  hasAudio,
}));

export async function fetchSample(s: Sample): Promise<File> {
  const res = await fetch(sampleUrl(s));
  if (!res.ok) throw new Error(`Could not load demo${s.id}.mp4 (${res.status})`);
  return new File([await res.blob()], `demo${s.id}.mp4`, { type: 'video/mp4' });
}
