// The two worlds you can fly to. Earth: dark hatched sea, pale land with real coasts, city lights at night. The years: a pale shallow sea ringed like the dial of a watch.
import * as THREE from 'three'
import { inkU, INK_GLSL } from './ink.js'
import { clamp, rnd, TAU, slice } from './util.js'

// ───────────────────────────── The map, by hand ─────────────────────────────
// Every line is a run of "longitude latitude" pairs in degrees. Coasts get their small bays from `crinkle`, so far-off coasts are sparse and the American north-east is close to true.

const AMERICAS = `-168 65.6 -166.5 64.5 -161 64.6 -161 63.5 -164.5 63 -166 61.7 -165 60.5 -162 59.9 -162 58.6 -158.5 58.7 -157.3 57.5 -160.5 56 -164.8 54.7 -162 55 -158 56.3 -154 57.8 -153.3 59.2 -151.8 60.8 -150.2 61.2 -151.5 59.3 -148.5 60 -146 60.8 -144 60 -139.7 59.6 -136.5 58.2 -134 56.8 -131 55 -130.2 54 -127.8 52 -127.3 50.8 -124.8 49.9 -122.8 49 -122.4 47.4 -123 48.1 -124.7 48.4 -124 46.2 -124.1 44 -124.5 42.8 -124.1 41 -124.3 40.3 -123.7 39 -122.5 37.7 -121.9 36.6 -120.6 34.6 -118.4 33.9 -117.2 32.6 -116 30.5 -115.7 29.8 -114.1 28.1 -115 27.8 -113.5 26.6 -112.2 25 -112 24.4 -110.2 23 -109.5 23.3 -110.5 24.5 -111.3 26 -112.7 27.8 -114.7 30 -114.8 31.6 -113 31.2 -112.2 29.2 -110.5 27.6 -109.2 26 -107.8 24.5 -105.7 22.4 -105.4 20.5 -103.5 18.3 -101 17.4 -98 16.2 -95.2 16.1 -94 16 -92.2 14.6 -90 13.8 -87.6 13.1 -87 12.3 -85.8 11 -85.7 10 -83.7 9 -82.9 8.2 -81.2 7.6 -80.2 7.4 -80 8.2 -79.3 9 -78.2 8.1 -77.8 7.2
-77.5 6.5 -77.4 4 -78.8 2 -80 .8 -80.9 -1 -79.9 -2.6 -81.2 -4.5 -81.1 -6 -79.5 -7.8 -78.2 -10 -76.3 -13.8 -75 -15.5 -71.3 -17.8 -70.2 -19 -70.2 -22 -70.6 -25.5 -71.5 -29 -71.6 -33 -72.7 -35.7 -73.5 -38 -73.6 -41 -74.2 -43.5 -75.5 -46.7 -75 -50 -74 -52.5 -71.5 -54 -67.3 -55.8 -65.2 -54.7 -68.3 -52.7 -69.1 -51 -67.6 -49.5 -65.8 -47.8 -67.4 -46 -65.5 -45 -65 -43 -65 -41 -62.2 -40.7 -62 -39 -58 -38.3 -56.8 -36.5 -57.2 -35.4 -58.4 -34.2 -56.2 -34.9 -54 -34.6 -52.2 -32.5 -50.2 -30 -48.7 -28 -48.6 -26 -46.3 -24 -43.2 -23 -41.9 -22.7 -40.9 -21.5 -39.7 -19.5 -39.1 -17.5 -39 -13 -37.3 -11.5 -35.3 -9 -34.9 -7 -35.3 -5.2 -37.2 -4.8 -38.6 -3.7 -41 -2.9 -44 -2.5 -46 -1 -48.4 -1 -50.6 -.4 -50 1.8 -51.3 4 -53.5 5.6 -57 6 -59 8 -61 9.5 -62 10.6 -64.5 10.2 -66.2 10.6 -68.3 10.8 -70 12 -71.4 11 -71.6 9.6 -72 11.6 -71.6 12.4 -74.2 11.2 -75.5 10.3 -76.8 8.5 -77.3 8.7 -79 9.5 -80.5 9 -82.2 9 -83.5 10.5 -83.8 12.5 -83.2 15 -85.5 15.9 -88.2 15.8 -88.1 18.2 -87.5 19.7 -86.8 21.4 -88.5 21.5 -90.3 21.1 -90.7 19.4 -92 18.6 -94.5 18.1 -96.1 19.2 -97.3 21 -97.8 23 -97.2 25.8 -97.4 27.4 -95.5 28.8 -94.6 29.4 -92.2 29.5 -90.9 29.1 -89.4 29 -89.7 30.2 -88.1 30.3 -87.2 30.4 -85.4 29.7 -84 30.1 -82.8 29 -82.7 27.8 -81.9 26.3 -81.1 25.2 -80.4 25.2 -80.1 26.5 -80.6 28.4 -81.3 29.9 -81.4 31 -80.9 32 -79.3 33.1 -78.9 33.8 -77.9 33.9 -76.5 34.6 -75.5 35.25 -75.9 36.6 -76 36.92
-76.35 37 -76.25 37.6 -76.4 38.2 -76.5 39 -76.1 39.45 -76.2 38.7 -75.85 38 -76 37.15 -75.6 37.5 -75.1 38.4 -75.1 38.75 -75.4 39.2 -75.55 39.6 -75.15 39.25 -74.93 38.95 -74.4 39.4 -74.08 39.8 -74 40.42 -74.27 40.5 -74.05 40.65 -74.02 40.75 -73.92 40.85 -73.7 40.98 -73.2 41.17 -72.4 41.28 -71.88 41.33 -71.45 41.45 -71.38 41.78 -71.1 41.5 -70.65 41.55 -70 41.62 -69.93 41.75 -69.98 41.95 -70.2 42.07 -70.06 41.8 -70.5 41.78 -70.7 42.2 -71 42.35 -70.62 42.65 -70.8 43 -70.3 43.6 -69.2 43.95 -68.8 44.4 -68.3 44.25 -67 44.8 -66.3 45.15 -65 45.45 -64.5 45.8 -63.7 45.35 -64.4 45.2 -65.8 44.6 -66.1 43.8 -65.5 43.5 -63.6 44.5 -61.3 45.2 -60 45.9 -60.4 47 -61.5 45.9 -63 45.8 -64.5 46.2 -64.9 47 -65.2 47.8 -66.3 48 -64.3 48.5 -64.6 49.1 -67 49 -68.5 48.4 -70.9 46.95 -70 47.7 -69 48.7 -67.3 49.3 -66.4 50.2 -62 50.2 -60 50.2 -57.5 51.4 -55.8 52.5 -56 53.6 -57.5 54.6 -60 55.3 -61.8 57 -62.5 58.5 -64.6 60.3 -66 58.9 -69.3 58.9 -69.5 61 -73.5 62.4 -77.5 62.5 -78 60.5 -77.3 59 -78.5 58.7 -76.6 57.2 -76.6 56 -79 54.7 -79 53.5 -78.8 51.8 -80 51.3 -82.2 53 -82.3 55.1 -85 55.3 -88 56.6 -92.5 57 -94.8 58.8 -94.7 60.3 -93 61.9 -90.7 63.2 -87.5 64 -86.5 65.8 -84 66.4 -81.5 67.3 -81.5 69.2 -85 69.7 -85.5 68.2 -88 68.3 -90 69 -92 70.2 -94.5 71.9 -95.8 69.8 -94.5 68.3 -98 67.8 -102 67.7 -109 68 -114 68 -115.3 69 -118 69 -124 69.9 -128 70.3 -131 69.7 -135 69.2 -139 69.6 -145 70 -152 70.8 -156.6 71.3 -162 70.2 -166.3 68.4 -163.8 67 -162 66.2 -164.5 66.5`
const OLD_WORLD = `25.7 71 31 70.3 34 69.3 41 67.7 40.5 66.4 34.5 66.7 32.7 67.1 34.8 64.4 37.5 63.9 37 65 40 64.7 42 66.4 44.2 66 44.2 68.3 46 68 46 66.9 50 68.2 54 68.3 59 68.8 61 69.7 65 69.2 67 68.8 66.9 70.5 67 71.5 70 73 72.8 72.7 72.5 70.5 73.2 67.8 74.5 68.8 74 70.8 75 72.7 78 72.3 80.5 73.6 86.5 74 87 75 95 76.1 104 77.7 113 76 113.5 74 106.5 73.1 110 74 118 73 123.5 73.2 127 73.4 129.5 71 133 71.5 139.5 71.6 140 72.6 150 71.6 160 69.6 170 69 171 70 176 69.8 180 69 185 67.3 190 66 187.5 64.4 182 65.4 178.5 64.5 179.3 62.4 174 61.7 170.3 60 166 60 163.3 58 162.5 56.2 161.9 55 160 53.2 156.7 51 155.6 54 155.7 57 158 58.2 161.9 60.4 163.7 62.5 160 61.8 156.7 61.5 154.3 59.6 150 59.6 143 59.3 135.2 54.7 139 54.2 141.3 53.2 140.5 50.5 140.3 48 136 44.5 132.3 43.2 130.7 42.3 129.7 41 127.5 39.8 129.2 37 129.3 35.3 126.5 34.4 126.5 36.8 125 38 124.7 39.6 121.5 38.9 122 40.6 118.5 39 117.7 38.5 119 37.3 122.5 37.2 120.2 35.8 119.3 34.8 121 32.6 121.9 31.2 120.8 30.3 122 29.7 121.5 28.2 119.6 25.7 117.5 23.7 114.2 22.3 111 21.5 110.2 20.4 109.8 21.5 108 21.6 106 20 105.7 18.9 107.5 16.6 108.9 15.2 109.3 12.6 107.2 10.5 105 8.7 104.9 10.2 102.5 12 100.9 13.4 100 13.2 99.3 11 99.4 9.3 100.4 7.4 102.2 6.2 103.4 4.3 104.2 1.4 103.4 1.4 101.3 2.9 100.4 5.5 98.3 8 98.6 10.5 97.6 16 96.2 16.4 95.3 15.8 94.3 16 94.5 18.3 93.3 20 92 21.5 91.2 22.7 89 21.8 87 21.3 86.6 20 85 19.4 82.3 16.7 80.2 15.5 80.2 13.3 79.8 10.4 78.9 9.4 77.6 8.1 76.3 9.9 74.8 13 73.5 16 72.8 19 72.7 21.5 70.5 20.8 69 22.3 70.3 22.9 67.6 23.8 66.6 25.2 61.7 25.1 57.3 25.7 56.8 27.1 54.5 26.6 51.5 27.8 50.2 30 48 30 48.2 28.7 50 26.7 50.8 24.8 51.2 26.1 51.6 24.2 54 24.1 56.1 26.1 56.5 24.8 58.7 23.5 59.8 22.4 57.8 19 55.2 17.4 52.2 15.6 48.8 14 45 12.8 43.4 12.7 42.8 15.5 41 18.5 39.1 21.3 37.2 24.5 35 28 34.6 29.4 34.3 27.8 32.6 29.9
33.5 27.9 35.5 24 37.2 21 37.4 18.8 38.6 18 39.8 15.4 43.1 12.6 43.2 11.5 44.5 10.4 48 11.2 51.2 11.9 50.8 9.5 48 4.5 45 1.8 42 -1 40.2 -2.7 39 -5 39.4 -7 40.5 -10.5 40.7 -15 37 -17.7 34.8 -19.9 35.5 -22 35.4 -24 32.8 -25.8 32.6 -28 31 -29.9 28.2 -32.8 25.7 -34 22 -34.1 20 -34.8 18.4 -34.2 18.3 -32.6 17.2 -29.7 15.2 -27 14.5 -22.7 12 -18 12.6 -15.5 13.8 -11 13 -8.9 12.3 -6.1 11.8 -4.7 9.3 -2 8.8 -.7 9.5 1 9.6 3.5 8.5 4.6 6 4.3 4.4 6.3 1.2 6.1 -2 4.8 -4 5.2 -7.6 4.4 -9.3 5.5 -11.4 6.8 -13.2 8.7 -14.8 10.8 -16.7 12.5 -17.4 14.7 -16.4 16.5 -16.2 19 -17 21 -16 23.7 -14.7 25.8 -12.9 27.9 -10 29.5 -9.8 31.4 -7.6 33.6 -6 35.8 -5.3 35.9 -3 35.3 -1 35.7 3 36.9 10 37.3 11 36.9 10.5 35.2 10.2 34.2 11.2 33.2 15.2 32.3 19 30.3 20 31.3 21.7 32.9 25 31.6 29 30.9 31 31.5 34.2 31.3 35 33 35.8 35.5 36.1 36.7 34 36.2 32.5 36.1 30.6 36.8 28.3 36.7 27 38 26.3 39.4 26.5 40.4 24 40.8 22.8 40.4 23.8 38.8 24 37.7 22.8 36.5 21.3 37.6 20 39.7 19.4 41.5 17 43 14.5 45.2 13.6 45.7 12.3 45.2 12.5 44.2 14 42.5 16.1 41.8 18.4 40.1 17 40.5 17.1 39 15.8 37.9 15.9 39.8 14.3 40.7 12.2 41.8 10.4 43 8.8 44.4 7 43.5 4.5 43.4 3.1 42.7 3.2 41.8 .7 40.7 -.3 39.4 .1 38.7 -.8 37.6 -2.2 36.7 -5.4 36.1 -6.4 36.8 -8.9 37 -9.4 38.7 -8.8 41 -8.9 43 -7.8 43.7 -1.8 43.4 -1.2 45.5 -2.3 47.2 -4.7 48.1 -4.5 48.6 -1.6 48.7 -1.7 49.7 .1 49.5 1.6 50.7 3.5 51.5 4.8 53 8.2 53.6 8.2 55.5 8.3 57 10.6 57.7 10.3 56.2 9.8 55 11 54 14 54 18.3 54.7 19.9 54.6 21 55.5 21.2 57 22.6 57.7 24.3 57.2 23.5 58.7 24.7 59.5 28 59.6 30 59.9 28.5 60.6 25 60.2 22.9 59.9 21.3 61 21.3 63 25.2 65 24 65.8 22 65.6 21.3 64.3 17.5 62.3 17.2 60.7 18.8 59.8 16.7 58.4 16.4 56.6 14.3 55.5 12.9 55.5 11.3 58.5 10.6 59.4 9.7 59 7 58 5.5 58.8 5 61.5 8.5 63.4 11 64.6 14 67.2 18 69.5`
const ICE = `-180 -78 -165 -78.3 -158 -77 -147 -75.8 -135 -74.5 -115 -74 -102 -74.5 -100 -72.5 -88 -73 -78 -73 -68 -72 -67.5 -67.5 -62 -64.5 -57.2 -63.3 -61 -66 -62 -70 -61 -74 -65 -76 -58 -77.5 -45 -78 -35 -78 -26 -75.8 -16 -73 -8 -71 10 -70 25 -70 34 -68.7 45 -67.7 55 -66 67 -67.7 72 -70 78 -68.5 88 -66.7 100 -65.8 115 -66.7 130 -66.2 145 -67 160 -69.5 170 -71.7 166 -75 163 -78 180 -78 180 -95 -180 -95`
const ISLANDS = `142.5 -10.7 143.6 -14.3 145.3 -15 146.2 -18.8 149 -20.4 150.8 -23.3 153.1 -25.5 153.5 -28.5 152.5 -32.2 150.8 -34.8 150 -37.3 147 -38.3 146.3 -39.1 144.6 -38.2 141 -38.1 139.3 -35.8 138 -35.6 137.8 -32.8 136 -34.9 134.2 -32.9 131 -31.5 126 -32.3 123.8 -33.9 120 -33.9 118 -35 115 -34.3 115.8 -32 114.6 -28.8 113.5 -26 113.8 -22.2 117 -20.7 121 -19.5 122.3 -17.5 124.5 -16.3 126.8 -14 129.5 -14.9 130.8 -12.4 132.6 -11.5 136.8 -12.2 135.6 -14.8 139.5 -17.5 141 -16.5 141.7 -12.8
-74.03 40.58 -73.9 40.77 -73.5 40.9 -72.65 40.97 -72.3 41.15 -72.6 40.92 -71.87 41.07 -72.5 40.83 -73.3 40.62
-70.8 41.35 -70.5 41.4 -70.5 41.33
-70.2 41.27 -69.97 41.32 -70 41.24
-64.3 46.8 -63.8 46.45 -62 46.45 -62.6 46.2 -63.9 46.25
-59.3 47.7 -58.5 49 -57 51.2 -55.7 51.6 -56 50 -53.6 49.2 -52.8 47.5 -53.8 46.8 -55.8 46.9
-64.3 49.9 -62 49.4 -61.8 49.1 -63.5 49.3
-128.3 50.7 -125.3 50 -123.5 48.4 -125.5 48.8 -127.8 50.1
-133 54.1 -131.7 54 -131.2 52.2
-154.7 57.4 -152.4 58.2 -152.3 57.4 -154 56.8
-84.9 21.9 -82.5 23.1 -80 23 -77 21.7 -74.2 20.2 -77.7 19.8 -78 20.7 -81.5 22.1
-74.4 18.4 -73 19.8 -70 19.8 -68.4 18.6 -71 18
-78.3 18.3 -77 18.4 -76.3 17.9
-67.2 18.4 -65.7 18.4 -65.9 18
-61.9 10.7 -61 10.8 -61 10.1 -61.8 10.1
-78.2 25.1 -77.8 24.7 -77.6 23.8 -78.3 24.5
-72 41.2 -71.9 41.22 -71.95 41.19
-61.3 66.7 -64 65 -65 62.5 -68 62.8 -72 64.5 -78 65.4 -73.5 67.8 -78 70 -88 70.8 -90 73.5 -81 73.7 -76 72.5 -69 70.5
-105 73.5 -101.5 70 -103 69.1 -113 68.6 -117 70 -118.5 71.5 -112 73
-125 72 -122 71.2 -118 73.3 -123 74.4
-90 76.8 -91 74.8 -80.5 74.7 -80 75.8
-91 81.8 -85 77.5 -77.5 77.8 -75 79.5 -62 82.3 -68 83.1 -82 83
-117 76.5 -108 75 -105.5 75.8 -111 76.6
-97 80 -88 80.2 -91 81.2 -96 81
-87 65.4 -85 63.2 -80.5 63.8 -84 66
-73 78.2 -58 75.6 -54.5 72 -51 69.5 -53.7 67 -51 63.5 -48 61 -43.3 60 -40.5 64.7 -33 67.5 -22.5 70.3 -20 74 -19 77 -12 81.4 -30 83.5 -45 82.2 -62 81.2
-24 65.5 -22.3 66.4 -20 65.8 -16 66.5 -13.7 65 -18.8 63.4 -22.6 63.9 -21.8 64.4
-5.6 50.1 -3.5 50.3 1.2 51.2 .7 51.6 1.7 52.7 .3 53 -.2 54.2 -1.6 55.6 -3 56 -1.9 57.5 -4 57.7 -3.1 58.6 -5 58.5 -6 56.6 -4.8 55 -3 54.7 -3 53.5 -4.6 53.2 -4.2 52.3 -5.1 51.8 -3 51.5
-10 51.7 -6.4 52.2 -5.6 54.6 -7.5 55.3 -10 54.2 -9 53.2
11 79.5 20 80.2 27 80 21 78.3 17 76.7 14 77.8
52 71 56 73.5 68 76.8 60 75.8 55 73 58 70.8
142 54.2 143.5 51.5 143 49.2 143.4 47 142 46 142.2 49
130.2 33.6 131.7 33.5 131.4 31.4 130.2 31.3
132.5 34 134.6 34 133.2 32.9
130.9 34.2 133 35.5 136 35.8 137.3 37.4 139 38 140 40.6 141.3 41.4 142 39.5 141 38 140.8 35.8 139.5 35 137 34.6 135.7 33.5 135 34.6
140.2 41.6 140.5 43.3 141.8 45.4 145.2 43.6 143.3 42.1
121 25.2 121.9 25 120.8 22 120.1 23.2
108.7 19.3 110.5 20 110.5 18.8 109 18.3
120.4 16 120.6 18.5 122.2 18.4 121.6 16 124 13 121.5 13.8
125.3 12.4 125 10 123 9.2 122 11.5
122 7 123.5 8.5 126 9.3 126.3 6.8 125.3 5.8 124 7.2
109 1.5 111 2 113 3.3 116.8 7 119 5.2 117.8 1 116 -4 114.5 -4 110.2 -2.9
95.4 5.6 98 4.5 100.8 2 103.8 -1 106 -3.2 105.7 -5.8 102.3 -4 100 -.7
105.3 -6.7 108.5 -6.6 112.7 -6.9 114.5 -8.6 110 -8.1 106.5 -7.4
119.8 .5 121 1.2 125 1.6 123.5 .4 120.2 .6 121.3 -.9 123.3 -1 121.7 -2 122.8 -4.6 121.5 -4.6 120.9 -2.8 120.3 -5.5 119.5 -3.4 119.3 -1
131 -.8 134 -.8 135 -3.3 138 -1.7 142 -2.7 145.8 -5 147.8 -6.3 150.8 -10.4 147 -9.4 144 -7.7 142.8 -9.2 138.5 -8.3 138 -5.8 133 -4 132 -2.8
148.5 -5.7 152 -4.2 152 -5.4 149.8 -6.3
124 -10.2 127 -8.4 126.5 -9
116 -8.4 122.8 -8.3 120 -9
79.9 9.7 81.8 7.5 81 6.1 80 6.3
49.2 -12 50.4 -15.5 48 -22.2 47 -25 44.3 -25 43.4 -22 44.4 -20 44.3 -16.5 47 -15.3
144.7 -40.8 148.3 -40.9 148 -43 146.3 -43.5
172.7 -34.5 174.8 -36.5 178.4 -37.7 177 -39.6 175.3 -41.6 173.8 -39.3 175 -38
172.7 -40.6 174.3 -41.7 172.8 -43.8 170.7 -45.9 168.4 -46.6 166.5 -45.9 170.5 -43
164 -20.2 167 -22.2 166 -22.2
-156 20.2 -154.9 19.5 -155.7 19
12.5 38 15.6 38.2 15.1 36.7
8.2 40.9 9.6 41 9.5 39.2 8.5 39
8.6 42.5 9.4 43 9.4 41.5
23.6 35.5 26.2 35.2 24.8 34.9
32.4 35 34.5 35.6 33.6 34.8
-61 -51.4 -58 -51.5 -60 -52.2`.split('\n')
const LAKES = `-92 46.7 -90.5 47.5 -88.5 48.7 -86 48.7 -84.7 47.6 -84.8 46.5 -87.3 46.5 -88.5 47.1 -90.5 46.7
-87.8 42.2 -87.9 43.5 -87.5 44.9 -87 45.7 -85 46 -85.4 45.1 -86.4 44 -86.3 42.6 -87.1 41.7
-84.6 45.8 -82 46.1 -80.6 45.8 -80 44.6 -81.5 44.8 -81.7 43.3 -82.5 43.1 -83.5 43.9 -83.4 45
-83.4 41.8 -82.5 42 -80.4 42.7 -78.9 42.9 -80 42.2 -81.7 41.5
-79.8 43.3 -78.8 43.8 -77 44 -76.3 44.2 -76.3 43.5 -79 43.3
-73.45 44.9 -73.25 44.95 -73.3 44.1 -73.42 44
-98.5 53.8 -96.4 50.5 -97.2 51.5 -99.3 53
-117 61.2 -112 62.6 -109.5 62.8 -113.5 61
-124.5 66.3 -119 67 -118.5 65.6 -122.5 65.2
28 41.6 28.7 44 31 46.5 33.3 45.9 33.5 44.6 36.5 45.2 35.3 46.3 39 47 38 45.4 39.8 43.4 41.7 41.8 38 41 35 42 31.5 41.2 29.1 41.2
47.6 45.6 51.3 47 53 45.3 51 44.5 52.8 42 53.8 39.5 53.9 37 51 36.7 49 37.7 49.4 40.3 47.5 43
58.5 45 60 46.4 61.3 45.2 59.5 43.8
31.8 .2 34.1 .2 33.8 -2 32 -2.5
104 51.5 107.5 52.8 109.8 55.6 108.8 55.3 106 53
29.2 -3.4 31 -8.5 30.6 -8.6 29.4 -6`.split('\n')
/** Only drawn where the fine map is: the Hudson, the St Lawrence, the Mississippi and its helpers, and what runs to the Atlantic. */
const RIVERS = `-74.02 40.7 -73.95 41.3 -73.98 42 -73.75 42.8 -73.6 43.3 -74 43.8
-73.8 42.8 -75.2 43.1 -76.3 43.3
-70.9 46.95 -72.5 46.3 -73.5 45.5 -75 44.9 -76.3 44.2
-90.2 29.5 -91.2 30.8 -91 32.5 -90.2 35 -89.2 37 -90.3 38.8 -91.2 40.8 -90.2 42 -91.3 44 -93.2 45 -95 47.2
-89.2 37 -87.6 37.8 -85.7 38.2 -84.5 39.1 -82.2 38.7 -80.6 40.4 -79.2 41.8
-90.2 38.8 -92.5 38.6 -94.6 39.1 -96 41.3 -98 42.8 -100.5 44.5
-72.35 41.28 -72.6 42.2 -72.3 43.8 -71.6 45
-75.5 39.6 -75.1 40.1 -75 41 -75.3 42
-76.1 39.5 -76.9 40.3 -76.8 41.2 -75.6 42
-76.3 38 -77.05 38.8 -78 39.6
-81 32 -82 33.5 -83.2 34.8
-73.5 45.5 -76 45.5 -77.5 46.2 -79 47.2
-66.1 45.2 -66.8 46.2 -68 47.3
-88 30.6 -87.8 32 -86.8 33 -86.5 34.6
-82.45 43 -82.5 42.6 -83.1 42.2`.split('\n')
/** Mountain chains, drawn with short strokes either side of a crest. */
const RIDGES = `-150 62.8 -141 61 -134 59 -127 56 -121 52.5 -116.5 50.5 -113.5 47 -110.5 44 -107 40.5 -105.8 37 -106 33.5
-121.5 48.5 -121.8 44 -120.5 40 -118.5 36.5
-108 30.5 -105.5 26.5 -102.5 21.5 -99 18.5
-85.8 34.2 -83.5 35.7 -81 37.5 -79 39 -77.3 40.8 -75 42 -73.2 43.8 -71 45 -69 46
-74.5 43.5 -74 44.4
-75.8 6 -77.8 1 -78.8 -3 -77 -9 -73 -14 -69 -17.5 -68 -23 -69.7 -31 -71.3 -37 -72.5 -44 -73 -50
-7 31.5 -2 33.5 5 35.5
6.5 44.5 8 46.3 12 47 14.5 47
-1 42.9 2 42.6
15 44.5 19 43 22 41.5
22 48.5 25.5 47 25 45.5
41 43.3 45 42.3 48 41
34 37.3 40 38.7 45 38 50 36 55 36.7
46 35 50 31.5 54 29
60 66 59.5 60 58.5 54
68 35 73 36.5 77 34.5 81 30.5 86 28.2 92 28 97 28.5
74 40 80 42 87 43.5
78 36.5 86 36.5 94 36 101 37
88 49.5 96 51 103 52
120 56 130 57 137 60 142 64 150 64
126 70 128 66 131 63
36.5 13 39 9 37.5 5
30 1 29.5 -4 33 -9 35 -14
28.5 -29.5 31 -25
136 -3.8 141 -5 146 -7
146 -20 149 -25 152 -29 149 -35 147 -37
168 -45 171.5 -43
7 60.5 12 63.5 17 67.5
138 36.3 140 38.5`.split('\n')
/** Fronts and streaks of cloud: longitude, latitude, half-width in degrees at the middle. Kept over the sea, so no coast is lost. */
const FRONTS = `-58 30 -52 35 -44 40 -34 43 -24 48
-66 24 -56 27 -47 28 -38 33
-140 30 -148 36 -152 44 -146 51
-128 24 -138 20 -150 19 -162 22
-105 -8 -92 -5 -84 -7
-45 5 -34 7 -22 5 -12 1
-88 -36 -98 -42 -110 -46 -124 -44
-30 -30 -20 -37 -6 -41 10 -40
-50 -48 -36 -52 -20 -52 -4 -56
60 -40 74 -45 90 -44 104 -48
62 6 72 2 82 -3 92 -3
70 -20 82 -25 94 -24
156 32 166 38 176 42 188 41
140 14 150 10 162 8 174 9
168 -16 178 -22 190 -26
-168 -8 -154 -5 -138 -7
-160 -40 -146 -46 -130 -52
-10 58 -2 63 6 66
20 -8 26 -4 24 2
96 60 106 62 116 60
-108 58 -99 56 -90 52`.split('\n')
/** Storms: longitude, latitude, reach in degrees, which way they wind. */
const STORMS = [[-46, 50, 9, 1], [-60, 21.5, 5, 1], [-150, 47, 10, 1], [-22, -48, 10, -1], [-100, -50, 10, -1], [172, 47, 9, 1], [132, 21, 5.5, 1], [88, -42, 9, -1], [66, -17, 5, -1], [-128, -28, 7, -1], [-20, 62, 6, 1], [170, -46, 8, -1], [20, -56, 8, -1]]
/** Towns, for the night side: longitude, latitude, size. */
const TOWNS = `-74 40.7 30 -74.2 40.75 9 -73.6 40.8 8 -75.15 39.95 13 -76.6 39.3 8 -77 38.9 12 -71.05 42.35 11 -72.7 41.75 4 -72.9 41.3 4 -71.4 41.8 4 -73.75 42.65 3 -76.9 40.3 2 -75.5 40.6 3 -76.15 43.05 2 -77.6 43.15 3 -78.85 42.9 3 -79.4 43.7 10 -73.6 45.5 7 -75.7 45.4 3 -71.2 46.8 2 -80 40.45 4 -81.7 41.5 5 -83.05 42.35 7 -83 40 4 -84.5 39.1 4 -86.15 39.8 4 -87.65 41.85 13 -87.9 43 3 -93.2 45 6 -90.2 38.6 5 -94.6 39.1 4 -96 41.3 2 -90 35.1 3 -86.8 36.15 4 -85.75 38.25 2 -84.4 33.75 9 -80.85 35.2 5 -78.7 35.8 4 -77.45 37.55 3 -76.2 36.85 3 -80 32.8 2 -81.65 30.3 3 -81.4 28.5 5 -82.45 27.95 5 -80.2 25.9 9 -90.1 29.95 3 -86.8 33.5 2 -95.4 29.75 10 -96.9 32.8 11 -98.5 29.4 5 -97.7 30.3 4 -97.5 35.5 3 -105 39.7 5 -112 33.45 7 -111.9 40.7 3 -115.15 36.15 4 -118.2 34 17 -117.1 32.7 6 -121.5 38.6 3 -122.3 37.7 11 -122.65 45.5 4 -122.3 47.6 6 -123.1 49.25 4 -114.05 51.05 3 -113.5 53.5 3 -97.1 49.9 2 -63.6 44.65 1 -99.1 19.4 16 -103.35 20.7 5 -100.3 25.7 5 -90.5 14.6 3 -82.4 23.1 3 -69.9 18.5 3 -66.1 18.4 3 -79.5 9 2 -74.1 4.7 8 -75.6 6.2 4 -66.9 10.5 4 -78.5 -.2 3 -79.9 -2.2 3 -77 -12.05 8 -70.65 -33.45 7 -58.4 -34.6 13 -56.2 -34.9 2 -46.6 -23.5 17 -43.2 -22.9 11 -43.9 -19.9 5 -47.9 -15.8 4 -38.5 -13 4 -34.9 -8.05 4 -38.5 -3.7 4 -51.2 -30 4 -64.2 -31.4 2 -60 -3.1 2
-.1 51.5 14 -2 53 8 -4.2 55.9 3 -6.25 53.35 3 2.35 48.85 13 4.85 45.75 3 5.4 43.3 3 4.4 51.5 12 7 51.4 12 8.7 50.1 6 11.6 48.1 5 13.4 52.5 6 10 53.55 4 9.2 45.45 9 12.5 41.9 6 14.25 40.85 5 -3.7 40.4 8 2.2 41.4 6 -9.1 38.7 4 -5.98 37.4 2 16.4 48.2 4 19 47.5 4 14.4 50.1 3 21 52.2 4 23.7 38 5 26.1 44.4 3 29 41 13 32.85 39.9 5 30.5 50.45 5 37.6 55.75 16 30.3 59.95 7 24.9 60.2 2 18.05 59.3 3 10.75 59.9 2 12.6 55.7 3 31.25 30.05 15 30 31.2 5 34.8 32.1 5 36.3 33.5 3 44.4 33.3 6 51.4 35.7 10 46.7 24.7 6 55.3 25.2 6 39.2 21.5 4 -7.6 33.55 4 3.05 36.75 4 10.2 36.8 2 3.4 6.5 12 -.2 5.6 4 -4 5.35 4 7.5 9 3 32.5 15.6 3 38.75 9 3 36.8 -1.3 4 39.3 -6.8 3 15.3 -4.3 5 13.2 -8.8 4 28 -26.2 9 31 -29.85 4 18.4 -33.9 4
77.2 28.6 17 72.85 19.1 15 88.35 22.55 11 77.6 13 8 80.25 13.1 7 78.5 17.4 7 72.6 23 6 73.85 18.5 5 80.9 26.85 5 75.8 26.9 4 90.4 23.8 12 67 24.9 9 74.35 31.55 8 79.9 6.9 2 96.15 16.85 3 100.5 13.75 10 106.7 10.8 8 105.85 21 6 101.7 3.15 6 103.8 1.35 6 106.85 -6.2 16 112.75 -7.25 5 121 14.6 13 114.1 22.4 14 113.3 23.1 13 121.5 31.2 16 120.2 30.3 6 118.8 32 6 116.4 39.9 15 117.2 39.1 8 114.3 30.6 6 104.05 30.65 7 106.55 29.55 6 108.95 34.3 5 123.4 41.8 4 126.6 45.75 3 127 37.5 14 129.05 35.15 5 121.5 25.05 6 139.7 35.7 20 135.5 34.7 12 136.9 35.15 7 130.4 33.6 4 141.35 43.05 3 87.6 43.8 2 76.9 43.25 2 69.25 41.3 3 82.9 55 2 60.6 56.85 2 131.9 43.1 1 151.2 -33.85 7 145 -37.8 7 153 -27.45 4 115.9 -31.95 3 138.6 -34.9 2 174.75 -36.85 3`

// ───────────────────────────── Baking ─────────────────────────────

const RAD = Math.PI / 180, run = (s) => { const v = s.trim().split(/\s+/), o = []; for (let i = 0; i < v.length; i += 2) o.push([+v[i], +v[i + 1]]); return o }
/** Breaks long straight runs into small bays, always the same way: the bigger the step, the bigger the bay. */
function crinkle(pts, least, amount, closed = true, box = null) {
  const out = [], cut = (ax, ay, bx, by, deep) => {
    const c = Math.cos((ay + by) * 0.00873), dx = (bx - ax) * c, dy = by - ay, l = Math.hypot(dx, dy); if (l < least || deep > 8) { out.push([ax, ay]); return }
    const k = (rnd(ax * 1.31 + ay * 2.17 + bx * 0.73 + by * 3.1) - 0.5) * amount, mx = (ax + bx) / 2 - (dy * k) / Math.max(c, 0.2), my = (ay + by) / 2 + dx * k; cut(ax, ay, mx, my, deep + 1); cut(mx, my, bx, by, deep + 1)
  }
  const n = pts.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n]; if (Math.abs(a[1]) > 90 || Math.abs(b[1]) > 90 || (box && (Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[2] || Math.max(a[1], b[1]) < box[1] || Math.min(a[1], b[1]) > box[3]))) out.push(a); else cut(a[0], a[1], b[0], b[1], 0) }
  if (!closed) out.push(pts[n - 1]); return out
}
const LAND = [AMERICAS, OLD_WORLD, ICE, ...ISLANDS].map(run), WATER = LAKES.map(run)
function strandsOfCloud() {
  const all = []; FRONTS.forEach((f, i) => {
    const line = new THREE.CatmullRomCurve3(run(f).map(([x, y]) => new THREE.Vector3(x, y, 0))), w = 0.8 + rnd(i + 3) * 0.7, n = 18, p = new THREE.Vector3(), d = new THREE.Vector3()
    for (const [side, from, to, thick] of [[0, 0, 1, 0.8], [1, 0.12, 0.72, 0.45], [-1, 0.35, 1.05, 0.4], [2.1, 0.3, 0.6, 0.28]]) { const pts = []; for (let k = 0; k <= n; k++) { const t = clamp(from + ((to - from) * k) / n), bow = side * w * (1.25 + 0.5 * Math.sin(t * 5 + i)); line.getPoint(t, p); line.getTangent(t, d); pts.push([p.x - (d.y * bow) / Math.cos(p.y * RAD), p.y + d.x * bow]) } all.push({ pts, w: w * thick }) }
  })
  for (const [lon, lat, r, way] of STORMS) for (let arm = 0; arm < 3; arm++) {
    const pts = [], long = [1, 0.8, 0.55][arm]; for (let k = 0; k <= 26; k++) { const f = k / 26, a = way * (-f * 5.2 * long) + arm * 2.1 + lon, d = r * (0.08 + 1.05 * f ** 1.35 * long), wob = 1 + 0.1 * Math.sin(k * 1.9 + arm); pts.push([lon + (Math.cos(a) * d * wob) / Math.cos(lat * 0.01745), lat + Math.sin(a) * d * wob * 0.85]) }
    all.push({ pts, w: r * 0.085 })
  }
  return all
}
/**
 * One map as distances in degrees. r: how far inland (+) or out at sea (-). g: how far from a mountain crest. b: how far along that crest. a: how far outside a cloud, or on the fine map a river.
 * Distances stay smooth between the points of the picture, so an edge drawn from them is sharp at any size.
 */
function* bakeMap(t, x0, y0, x1, y1, W, H, reach, { least, clouds = false, rivers = false }) {
  const N = W * H, dx = (x1 - x0) / W, dy = (y1 - y0) / H, wrap = x1 - x0 > 359, sea = new Float32Array(N).fill(reach * reach), land = new Uint8Array(N), crest = new Float32Array(N).fill(81), along = new Float32Array(N), sky = new Float32Array(N).fill(rivers ? 0.3 : 1.3)
  const cosAt = new Float32Array(H); for (let j = 0; j < H; j++) cosAt[j] = Math.max(0.03, Math.cos((y0 + (j + 0.5) * dy) * 0.0174533))
  /** Calls put(index, squared distance, how far along 0..1) for every point near a segment. */
  const near = (ax, ay, bx, by, far, put) => {
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - far - y0) / dy)), j1 = Math.min(H - 1, Math.ceil((Math.max(ay, by) + far - y0) / dy))
    for (let j = j0; j <= j1; j++) {
      const c = cosAt[j], y = y0 + (j + 0.5) * dy - ay, ex = (bx - ax) * c, ey = by - ay, ll = ex * ex + ey * ey || 1e-9, m = Math.min(far / c, 180); let i0 = Math.floor((Math.min(ax, bx) - m - x0) / dx), i1 = Math.ceil((Math.max(ax, bx) + m - x0) / dx); if (!wrap) { i0 = Math.max(0, i0); i1 = Math.min(W - 1, i1) } else if (i1 - i0 >= W) i1 = i0 + W - 1
      const row = j * W; for (let i = i0; i <= i1; i++) { const x = (x0 + (i + 0.5) * dx - ax) * c; let t = (x * ex + y * ey) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = x - ex * t, qy = y - ey * t; put(row + (wrap ? ((i % W) + W) % W : i), qx * qx + qy * qy, t) }
    }
  }
  const toSea = (i, d) => { if (d < sea[i]) sea[i] = d }
  const shape = function* (pts, v) {
    let seen = wrap; if (!wrap) { let a = 999, b = -999, c = 999, d = -999; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y) } seen = b > x0 - 3 && a < x1 + 3 && d > y0 - 3 && c < y1 + 3 } if (!seen) return
    const p = crinkle(pts, least, 0.42, true, wrap ? null : [x0 - 3, y0 - 3, x1 + 3, y1 + 3]), rows = new Map(), n = p.length
    for (let k = 0; k < n; k++) {
      const [ax, ay] = p[k], [bx, by] = p[(k + 1) % n]; if (Math.min(ay, by) > -90 && !(Math.abs(ax) === 180 && Math.abs(bx) === 180 && ay < -60) && (wrap || (Math.max(ax, bx) > x0 - reach * 2 && Math.min(ax, bx) < x1 + reach * 2))) near(ax, ay, bx, by, reach, toSea); if (k % 24 === 0) yield
      if (ay === by) continue; const j0 = Math.max(0, Math.ceil((Math.min(ay, by) - y0) / dy - 0.5)), j1 = Math.min(H - 1, Math.ceil((Math.max(ay, by) - y0) / dy - 0.5) - 1); for (let j = j0; j <= j1; j++) { const y = y0 + (j + 0.5) * dy; let r = rows.get(j); if (!r) rows.set(j, (r = [])); r.push(ax + ((bx - ax) * (y - ay)) / (by - ay)) }
    }
    for (const [j, r] of rows) { r.sort((a, b) => a - b); for (let k = 0; k + 1 < r.length; k += 2) { let a = Math.ceil((r[k] - x0) / dx - 0.5), b = Math.ceil((r[k + 1] - x0) / dx - 0.5); if (!wrap) { a = Math.max(0, a); b = Math.min(W, b) } for (let i = a; i < b; i++) land[j * W + (wrap ? ((i % W) + W) % W : i)] = v } }
  }
  for (const p of LAND) yield* shape(p, 1); for (const p of WATER) yield* shape(p, 0)
  yield; for (let i = 0; i < N; i++) sea[i] = land[i] ? Math.sqrt(sea[i]) : -Math.sqrt(sea[i])
  yield; if (rivers) for (const s of RIVERS) { const p = crinkle(run(s), least, 0.5, false); for (let k = 0; k + 1 < p.length; k++) { const w = 0.05 * (1 - (0.6 * k) / p.length); near(...p[k], ...p[k + 1], 0.3, (i, d) => { const v = Math.sqrt(d) - w; if (v < sky[i]) sky[i] = v }) } }
  yield; let base = 0; for (const s of RIDGES) { yield; const p = crinkle(run(s), 1.2, 0.35, false); for (let k = 0; k + 1 < p.length; k++) { const [ax, ay] = p[k], [bx, by] = p[k + 1], l = Math.hypot((bx - ax) * Math.cos(ay * 0.01745), by - ay), from = base; near(ax, ay, bx, by, 3, (i, d, t) => { if (d < crest[i]) { crest[i] = d; along[i] = from + t * l } }); base += l } }
  if (clouds) for (const { pts, w } of strandsOfCloud()) { yield; const n = pts.length - 1; for (let k = 0; k < n; k++) near(...pts[k], ...pts[k + 1], w + 1.3, (i, d, t) => { const f = (k + t) / n, v = Math.sqrt(d) - w * Math.sin(Math.PI * (0.06 + 0.88 * f)) ** 0.7; if (v < sky[i]) sky[i] = v }) }
  yield; const px = t.image.data, half = THREE.DataUtils.toHalfFloat; for (let i = 0, o = 0; i < N; i++, o += 4) { if (i % 65536 === 0) yield; px[o] = half(sea[i]); if (crest[i] < 80) { px[o + 1] = half(Math.sqrt(crest[i])); px[o + 2] = half(along[i]) } else px[o + 1] = 0x4880; if (clouds || rivers) px[o + 3] = half(sky[i]) }
  t.needsUpdate = true
}
/** An empty picture for bakeMap to fill. */
function mapSheet(W, H, wrap) { const t = new THREE.DataTexture(new Uint16Array(W * H * 4), W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; if (wrap) t.wrapS = THREE.RepeatWrapping; return t }

// ───────────────────────────── What both worlds share ─────────────────────────────
// Both balls write alpha 0, which tells InkView to leave out its outline: they draw their own edge, which stays steady when they are tiny or huge.

const LENS_GLSL = /* glsl */ `uniform mat4 modelMatrix; uniform mat3 uBack; uniform vec4 uLens; uniform vec3 uEye, uSun; uniform float uMist, uTime, uPix, uGrow, uAcross;
${INK_GLSL}
/** The line of sight, straight from the pixel, so no edge of a mesh ever shows. */
vec3 sight(){ return normalize(transpose(mat3(viewMatrix)) * vec3(gl_FragCoord.xy * uLens.xy + uLens.zw, -1.)); }
// Lines at a steady spacing on screen along s. A line keeps its place when the next finer set comes in, so nothing jumps while the world grows.
float strokes(float s, float px, vec3 p, float w, float seed, float apart){
  if (w < .004) return 0.;
  px = max(px, 1e-7); float gap = px * uSpacing * apart, want = log2(1. / gap), lo = exp2(floor(want)), k = fract(want); vec3 q = p * lo;
  float wob = mix(n3(q * .2 + seed), n3(q * .4 + seed), k) - .5, press = .5 + mix(n3(q * .31 + seed * 7.7 + uBoil * .07), n3(q * .62 + seed * 7.7 + uBoil * .07), k), c = (s + gap * wob * 1.9) * lo, ppx = px * lo; k = smoothstep(.1, 1., k);
  return max(inkLine(c, w * press * (1. - .5 * k), ppx), inkLine(c * 2., w * press * k, ppx * 2.));
}
float strokes(float s, float px, vec3 p, float w, float seed){ return strokes(s, px, p, w, seed, 1.); }
float slope(float v){ return length(vec2(dFdx(v), dFdy(v))) + 1e-7; }
float calm(vec3 p){ return .815 + .03 * (n3(p * vec3(3., 9., 3.)) - .5) * (1. - uMist * .8); }
float rim(float ndv, float far, float L){ return .5 * smoothstep(2.4, 1.1, (1. - sqrt(max(0., 1. - ndv * ndv))) / max(far * uPix, 1e-5)) * smoothstep(-1., .1, L); } // a thin line round the edge, even at night
vec4 ink(float v){ return vec4(vec3(pow(max(v, 0.), 2.2)), 1.); }
`
function world(own, segs) {
  const u = { uSun: { value: new THREE.Vector3(-0.5, 0.45, 0.74).normalize() }, uMist: { value: 0 }, uTime: { value: 0 }, uLeast: { value: 3 }, uGrow: { value: 1 }, uPix: { value: 0.001 }, uAcross: { value: 1000 }, uLens: { value: new THREE.Vector4() }, uEye: { value: new THREE.Vector3() }, uBack: { value: new THREE.Matrix3() }, ...own, ...inkU }
  const mat = (o) => new THREE.ShaderMaterial({ uniforms: u, ...o, fragmentShader: LENS_GLSL + o.fragmentShader }), a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Matrix4()
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segs, segs * 0.6 | 0)); mesh.frustumCulled = false; mesh.renderOrder = -4
  const lens = (r, s, c) => { // everything measured once per camera, on the processor. uEye: where the camera is, in planet radii. uBack: from the world's directions to the planet's own
    const to = r.getRenderTarget() || r.domElement, w = to.width, h = to.height, P = c.projectionMatrix.elements, size = mesh.matrixWorld.getMaxScaleOnAxis(); a.setFromMatrixPosition(mesh.matrixWorld); b.setFromMatrixPosition(c.matrixWorld); const across = (size * P[5] * h) / b.distanceTo(a)
    u.uGrow.value = Math.max(1, u.uLeast.value / across); u.uAcross.value = across; u.uPix.value = 2 / (P[5] * h); u.uLens.value.set(2 / w / P[0], 2 / h / P[5], (P[8] - 1) / P[0], (P[9] - 1) / P[5]); u.uEye.value.copy(b).sub(a).divideScalar(size * u.uGrow.value); u.uBack.value.setFromMatrix4(m.copy(mesh.matrixWorld).invert()).multiplyScalar(size)
  }
  mesh.onBeforeRender = (r, s, c) => { lens(r, s, c); mesh.material.uniformsNeedUpdate = true }
  const add = (geo, material, order = 0, Kind = THREE.Mesh) => { const o = new Kind(geo, material); o.renderOrder = order; o.frustumCulled = false; o.onBeforeRender = () => { material.uniformsNeedUpdate = true }; mesh.add(o); return o }
  return { u, mat, mesh, add }
}
const GROW = 'uniform float uGrow; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uGrow, 1.); }'
const HIT = /* glsl */ `vec3 ray = sight(), o = uEye; float b = dot(o, ray), root = b * b - dot(o, o) + 1., far = max(0., -b - sqrt(max(root, 0.))); vec3 n = normalize(o + ray * far); float ndv = clamp(-dot(n, ray), 0., 1.), fp = far * uPix / max(.2, ndv), L = dot(n, uSun);`

// ───────────────────────────── Earth ─────────────────────────────

const MID = -78 // the longitude that looks along +z before any turning
const spot = (lon, lat, r = 1, v = new THREE.Vector3()) => v.set(Math.cos(lat * RAD) * Math.sin((lon - MID) * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos((lon - MID) * RAD)).multiplyScalar(r)
const FINE = [-104, 22, -48, 56]
/** Turns `mesh` so that its own direction `from`, with its own `north`, points along `to` in the world, north side towards `up`. */
function aimAt(mesh, from, north, to, up) {
  const basis = (z, y) => { const Z = z.clone().normalize(), X = y.clone().cross(Z); if (X.lengthSq() < 1e-6) X.set(1, 0, 0).cross(Z); X.normalize(); return new THREE.Matrix4().makeBasis(X, Z.clone().cross(X), Z) }
  mesh.quaternion.setFromRotationMatrix(basis(to, up).multiply(basis(from, north).transpose()))
}

/**
 * Earth, one unit in radius. u.uSun: where the light comes from. u.uMist: 0 to 1, even pale mist.
 * face(to, { lon, lat, up }): turns it so that a place (New York unless told otherwise) points along `to` in the world, north towards `up`.
 * It sways by `sway` radians instead of spinning right round, too slowly to see it turn back, so America never leaves the front.
 * moonAt: where the Moon stands, in world directions and Earth radii; face() puts it up and to the left of whoever it faces. moon: its mesh, to hide or move.
 */
export function makeEarth() {
  const wide = mapSheet(1792, 896, true), near = mapSheet(1408, 896), maps = (function* () { yield* bakeMap(wide, -180, -90, 180, 90, 1792, 896, 2.1, { least: 0.6, clouds: true }); yield* bakeMap(near, ...FINE, 1408, 896, 0.75, { least: 0.12, rivers: true }) })() // drawn a little at a time: see ready() below
  const own = { tMap: { value: wide }, tFine: { value: near }, uFine: { value: new THREE.Vector4(...FINE) }, uTurn: { value: 0 } }
  const { u, mat, mesh, add } = world(own, 224)
  mesh.material = mat({ vertexShader: GROW, fragmentShader: /* glsl */ `uniform sampler2D tMap, tFine; uniform vec4 uFine; uniform float uTurn;
void main(){
  ${HIT}
  vec3 p = uBack * n; float ct = cos(uTurn), st = sin(uTurn); p.xz = vec2(ct * p.x - st * p.z, st * p.x + ct * p.z); p = normalize(p);
  float lat = asin(clamp(p.y, -1., 1.)) * 57.29578, lon = atan(p.x, p.z) * 57.29578 + ${MID.toFixed(1)}, deg = fp * 57.29578;
  vec2 at = vec2(lon / 360. + .5, lat / 180. + .5); vec3 m = texture(tMap, at).rgb;
  vec2 f = (vec2(lon, lat) - uFine.xy) / (uFine.zw - uFine.xy), e = min(f, 1. - f); float fine = smoothstep(0., .07, min(e.x, e.y)), river = .3; if (fine > 0.) { vec4 near = textureLod(tFine, f, 0.); m.r = mix(m.r, near.r, fine); river = mix(.3, near.a, step(.5, fine)); }
  // Small bays, finer and finer as you come near, never finer than a pixel.
  float rough = mix(1., .22, fine), bay = 0.; { float a = .42, k = 55.; for (int i = 0; i < 5; i++) { float see = smoothstep(.5, .2, fp * k); if (see <= 0.) break; bay += a * see * (n3(p * k + float(i) * 11.3) - .5) * (i < 2 ? rough : 1.); a *= .36; k *= 2.9; } }
  float d = m.r + bay, dpx = min(slope(d), deg * 4.), land = smoothstep(-dpx * .8, dpx * .8, d);
  float small = smoothstep(.004, .012, fp);                                  // from far off: flat tones only
  float ice = max(smoothstep(-.6, .6, (lat - 76. + 9. * (n3(p * 6.) - .5) + 3. * (n3(p * 21.) - .5)) / max(deg, .3)), smoothstep(.0, .03, dot(p, ${(() => { const v = spot(-41, 73); return `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})` })()}) - .969) * land); ice = max(ice, land * smoothstep(-60., -63., lat));
  float sY = slope(p.y), day = smoothstep(-.02, .5, L), dusk = 1. - day;
  // The sea: level strokes, closest along the coasts.
  float shore = smoothstep(-1.9, -.1, d), sea = strokes(p.y, sY, p, mix(.40, .74, max(shore, .55 * dusk)) + .22 * (n3(p * vec3(5., 26., 5.)) - .5), 3.);
  float v = mix(.33 * (1. - .97 * sea), .13, small);
  // The land: almost blank paper, with mountains.
  float tall = smoothstep(1.7, .1, m.g) * step(.001, m.b), hach = 0.;
  if (tall > 0.) { float reach = .35 + 1.7 * n3(p * 75.), c = m.b * .0175 + m.g * .01; hach = strokes(c, min(slope(c), fp * 3.), p, .72 * smoothstep(reach, reach * .1, m.g), 7., 1.25); hach = max(hach, smoothstep(max(deg * 1.1, .035), 0., m.g - .01) * step(.42, n3(p * 40.)) * .9) * (1. - small * .6); }
  float ground = .87 - .1 * step(.56, n3(p * 8. + 3.) + .16 * (n3(p * 55.) - .5) + .07 * (n3(p * 210.) - .5) * smoothstep(.004, .0015, fp)) * (1. - ice); ground = mix(ground, .97, ice) * (1. - .9 * hach * (1. - ice));
  v = mix(v, ground, max(land, ice));
  float line = smoothstep(1.5, .5, abs(d) / dpx) * (1. - small); v *= 1. - .95 * line * (1. - ice * .5); v *= 1. - .85 * smoothstep(deg, -deg * .3, river) * land * smoothstep(.09, .04, deg);
  // Cloud: thin torn strands, white with a broken line underneath.
  float cl = texture(tMap, at + vec2(uTime * .00004, 0.)).a; if (cl < 1.1) {
    float torn = (n3(p * vec3(16., 30., 16.)) - .5) * .9 + (n3(p * vec3(50., 110., 50.) + 9.) - .5) * .5 * smoothstep(.016, .005, fp) + (n3(p * vec3(150., 340., 150.)) - .5) * .25 * smoothstep(.005, .0015, fp); cl += torn; float cp = min(slope(cl), deg * 4.), on = smoothstep(cp, -cp, cl), fold = smoothstep(1.4, .4, abs(cl + .34) / cp) * step(.46, n3(p * vec3(40., 70., 40.) + 5.));
    float under = smoothstep(cp * 3.2, cp * 1.8, cl) * (1. - on) * (1. - small); v = mix(v * (1. - .8 * under), .98 * (1. - .7 * fold * (1. - small)), on * mix(1., .6, small)); }
  // Day into night.
  float w1 = smoothstep(.42, .0, L); vec3 q = p + vec3(p.y * .4, 0., 0.); float s1 = dot(p, vec3(.62, .3, .5)), shade = strokes(s1, slope(s1), p, w1 * .95, 1.) * smoothstep(0., .22, w1);
  v *= mix(1. - .97 * shade, 1. - .8 * w1, small); v *= mix(.6, 1., smoothstep(.13 - dpx * .02, .16 + dpx * .02, L));
  float dark = smoothstep(.03, -.03, L), pale = .012 + .30 * line * smoothstep(-1., .0, L) + .07 * land; v = mix(v, pale + .10 * strokes(p.y, sY, p, .16, 3.) * (1. - land) * smoothstep(-.5, 0., L) * (1. - small), dark);
  v = mix(v, mix(.62 * smoothstep(-.3, .4, L), .9, smoothstep(.3, .7, fp)), smoothstep(.06, .2, fp));   // from very far away: one pale dot
  v = max(v, .6 * rim(ndv, far, L)); v = mix(v, calm(p), smoothstep(0., .92, uMist));
  gl_FragColor = vec4(ink(v).rgb, 0.);
}` })
  // The air: one thin bright line just outside the day side, and a fainter breath above it.
  add(new THREE.SphereGeometry(1.045, 160, 96), mat({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: GROW, fragmentShader: /* glsl */ `void main(){
  vec3 ray = sight(); float b = -dot(uEye, ray); if (b < 0.) discard; vec3 q = uEye + ray * b; float r = length(q), px = b * uPix, h = r - 1., L = dot(q / r, uSun), lit = smoothstep(-.22, .35, L);
  float at = max(.0045, px * 2.6), wide = max(.0012, px * .85), v = smoothstep(wide + px, wide - px * .2, abs(h - at)) * lit + .16 * smoothstep(.034, .004, h) * step(0., h) * lit * lit; v *= smoothstep(.05, .012, px);
  gl_FragColor = vec4(vec3(pow(v, 2.2) * (1. - uMist)), 1.); }` }), -2)
  // Towns at night: points, so they stay pinpricks however near you come.
  const towns = TOWNS.trim().split(/\s+/).map(Number), P = [], S = [], v = new THREE.Vector3(); let seed = 1
  for (let i = 0; i < towns.length; i += 3) { const [lon, lat, size] = towns.slice(i, i + 3), n = Math.round(4 + size * 3.2), wide = 0.12 + size * 0.045; for (let k = 0; k < n; k++) { const a = rnd(seed++) * TAU, d = k ? wide * rnd(seed++) ** 1.6 * 1.5 : 0; spot(lon + (Math.cos(a) * d) / Math.cos(lat * RAD), lat + Math.sin(a) * d, 1.0012, v); P.push(v.x, v.y, v.z); S.push(k ? 0.35 + 0.4 * rnd(seed++) : Math.min(1.7, 0.55 + size * 0.055)) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(S, 1))
  add(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: /* glsl */ `attribute float s; varying float vA; uniform float uTurn, uAcross, uMist; uniform vec3 uSun, uEye; uniform mat3 uBack;
void main(){ float c = cos(uTurn), t = sin(uTurn); vec3 p = vec3(c * position.x + t * position.z, position.y, -t * position.x + c * position.z), sun = uBack * uSun, eye = uBack * uEye; float near = smoothstep(120., 1500., uAcross), night = smoothstep(.02, -.1, dot(p, sun)), front = smoothstep(.02, .2, dot(normalize(p), normalize(eye - p)));
  float size = s * mix(1.5, 4., near); vA = night * front * (1. - uMist) * min(1., s * mix(.35, 1.5, near)) * min(1., size * size / 2.) * smoothstep(50., 160., uAcross); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); gl_PointSize = max(1.5, size); if (vA < .01) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(vA * smoothstep(.5, .25, length(gl_PointCoord - .5))), 1.); }' }), -1, THREE.Points)
  // The Moon, far closer than it should be, so both fit in one drawing.
  const mu = { uSun: u.uSun, uMist: u.uMist, ...inkU }, moon = add(new THREE.SphereGeometry(0.17, 64, 40), new THREE.ShaderMaterial({ uniforms: mu, vertexShader: 'varying vec3 vP, vN; void main(){ vP = position / .17; vN = mat3(modelMatrix) * position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */ `varying vec3 vP, vN; uniform vec3 uSun; uniform float uMist; ${INK_GLSL}
void main(){ vec3 p = normalize(vP); float px = length(fwidth(p)), pit = 0.; for (int i = 0; i < 2; i++) { float k = i == 0 ? 2.6 : 5.5; vec3 q = p * k + float(i) * 7.3, c = floor(q); vec3 o = vec3(h3(c), h3(c + 17.), h3(c + 41.)) * .4 + .3; float r = length(q - c - o), R = .16 + .16 * h3(c + 5.); pit = max(pit, smoothstep(px * k * 1.4, 0., abs(r - R)) * step(length(c + o) - k, 1.) * smoothstep(.09, .03, px * k)); }
  float sea = step(.55, n3(p * 2.1 + 4.)); gl_FragColor = vec4(inkTone(clamp(dot(normalize(vN), uSun) * 1.15, 0., 1.), p, p, vec3(.3, 1., .2), .95 - .25 * sea) * (1. - .85 * pit) * (1. - uMist), 1.); }` }), -3), inv = new THREE.Quaternion()
  const earth = {
    /** Draws the maps, a few milliseconds at a time. Until then the globe is blank, so call it before anyone is in space. */
    ready: () => slice(maps),
    mesh, u, moon, moonAt: new THREE.Vector3(), sway: 0.16, turn: 0,
    face(to, { lon = -74, lat = 40.7, up = new THREE.Vector3(0, 1, 0) } = {}) { aimAt(mesh, spot(lon, lat), new THREE.Vector3(0, 1, 0), to, up); const z = to.clone().normalize(), x = up.clone().cross(z).normalize(); earth.moonAt.copy(x).multiplyScalar(-1.4).addScaledVector(z.cross(x), 0.95); moon.visible = true; return earth },
    /** For Earth as the ground under the visitor: New York lies `ahead` radians in front of the point right below, north away from them. Hides the Moon. `forward`: the way they look, level. */
    horizon(forward = new THREE.Vector3(0, 0, -1), ahead = 0.5) { const f = forward.clone().setY(0).normalize(); earth.face(f.clone().multiplyScalar(Math.sin(ahead)).setY(Math.cos(ahead)), { up: f.multiplyScalar(Math.cos(ahead)).setY(-Math.sin(ahead)) }); moon.visible = false; return earth },
    update(t) { u.uTime.value = t; u.uTurn.value = earth.turn + earth.sway * Math.sin(t * 0.03); moon.position.copy(earth.moonAt).applyQuaternion(inv.copy(mesh.quaternion).invert()) },
  }
  earth.face(new THREE.Vector3(0, 0, 1), { lon: -78, lat: 27 }); earth.update(0); return earth
}

// ───────────────────────────── The years ─────────────────────────────

const CREST = 0.92 // how far the great wave stands from the middle of the dial, as an angle

/**
 * His career: one shallow sea where time runs fast. One unit in radius, with a dial of broken rings out to 1.95. u.uSun and u.uMist as for Earth; mist takes the dial and the wave with it.
 * face(to, { lean, roll }): turns it so the dial shows its face to someone standing along `to`: lean is how far the face tips up towards them, roll how far it hangs to one side.
 * turnTime: seconds for the hand to go once round.
 */
export function makeYears() {
  const { u, mat, mesh, add } = world({ uHand: { value: 0 } }, 192)
  mesh.material = mat({ vertexShader: GROW, fragmentShader: /* glsl */ `
void main(){
  ${HIT}
  vec3 p = normalize(uBack * n); float a = acos(clamp(p.y, -1., 1.)), small = smoothstep(.006, .02, fp), px = min(slope(a), fp * 6.);
  // Rings on the water, spreading from the middle of the dial. Most of the paper stays white.
  float quiet = n3(p * vec3(3., 5., 3.) + 2.), s = a - uTime * .0025, w = mix(.0, .16, smoothstep(.38, .75, quiet)) + .05 * smoothstep(.3, .1, L); float rings = strokes(s, px, p, w, 3., 2.6);
  float swell = a * 9. - uTime * .05 + (n3(p * 3.) - .5) * .5, sp = px * 9., bold = inkLine(swell, max(.03, sp * 1.1) * (.6 + .8 * quiet), sp) * step(.3, n3(p * vec3(9., 4., 9.) + 3.));
  float v = .95 - .13 * smoothstep(.55, .1, L); v *= 1. - .85 * rings * mix(1., .35, small); v *= 1. - .85 * bold * mix(1., .5, small);
  // The hollow in front of the great wave.
  float az = atan(p.z, p.x), tall = pow(.5 + .5 * cos(az - uTime * .05 - 1.9), 7.); float hollow = smoothstep(.0, .03, a - ${CREST}) * smoothstep(.12 + .14 * tall, .04, a - ${CREST}) * tall; v *= 1. - .85 * strokes(a, px, p, hollow * .8, 6.) * (1. - small); v *= 1. - .4 * hollow * small;
  float w1 = smoothstep(.34, -.05, L), s1 = dot(p, vec3(.8, .35, .45)), shade = strokes(s1, slope(s1), p, w1 * .9, 1.) * smoothstep(0., .22, w1); v *= mix(1. - .96 * shade, 1. - .75 * w1, small);
  float dark = smoothstep(.0, -.05, L); v = mix(v, .015 + (.34 * bold + .24 * rings) * smoothstep(-1.2, .1, L), dark);
  v = mix(v, mix(.95 * smoothstep(-.4, .2, L), .97, smoothstep(.3, .7, fp)), smoothstep(.06, .2, fp));
  v = max(v, rim(ndv, far, L));
  v = mix(v, calm(p), smoothstep(0., .92, uMist)); gl_FragColor = vec4(ink(v).rgb, 0.);
}` })
  // The great wave: a real ridge standing round the world, tallest at one place that travels round. (along the ground, height) from its back, over the lip, to the hollow.
  const cut = new THREE.CatmullRomCurve3([[-0.24, -0.004], [-0.15, 0.012], [-0.08, 0.043], [-0.03, 0.082], [0.012, 0.105], [0.05, 0.106], [0.082, 0.088], [0.094, 0.062], [0.078, 0.076], [0.05, 0.074], [0.03, 0.054], [0.026, 0.028], [0.042, 0.006], [0.08, -0.004]].map(([x, y]) => new THREE.Vector3(x, y, 0))).getSpacedPoints(44), round = 420, W = [], I = [], n = cut.length
  for (let i = 0; i <= round; i++) for (let k = 0; k < n; k++) { W.push((i / round) * TAU, cut[k].x, cut[k].y); if (i < round && k < n - 1) { const q = i * n + k; I.push(q, q + 1, q + n, q + 1, q + n + 1, q + n) } }
  const along = []; for (let i = 0; i <= round; i++) for (let k = 0; k < n; k++) along.push(k / (n - 1))
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); wg.setAttribute('k', new THREE.Float32BufferAttribute(along, 1)); wg.setIndex(I)
  add(wg, mat({ side: THREE.DoubleSide, vertexShader: /* glsl */ `attribute float k; varying float vK; varying vec3 vQ, vN; uniform float uTime;
void main(){ float f = position.x, rise = .16 + .92 * pow(.5 + .5 * cos(f - uTime * .05 - 1.9), 7.) * (1. + .06 * sin(f * 9. + uTime * .3) + .04 * sin(f * 23. - uTime * .4)), a = ${CREST} + .012 * sin(f * 5. + uTime * .1) + position.y * rise; vec3 up = vec3(sin(a) * cos(f), cos(a), sin(a) * sin(f)); vK = k; vQ = vec3(cos(f), sin(f), a); vN = mat3(modelMatrix) * up; gl_Position = projectionMatrix * modelViewMatrix * vec4(up * (1. + position.z * rise), 1.); }`, fragmentShader: /* glsl */ `varying float vK; varying vec3 vQ, vN;
void main(){ float f = atan(vQ.y, vQ.x), L = dot(normalize(vN), uSun), small = smoothstep(700., 160., uAcross); vec3 q = vec3(normalize(vQ.xy) * 6., vK * 3.);
  float px = length(vec2(length(dFdx(vQ.xy)), length(dFdy(vQ.xy)))), lines = strokes(f + vK * .12, px, vec3(vQ.xy, vK * .2), vK > .55 ? .6 : .13, 5., vK > .55 ? 1.2 : 2.4), lip = .47 + .13 * (n3(q * 5.) - .5) + .05 * (n3(q * 17.) - .5), kp = slope(vK), face = smoothstep(lip - kp, lip + kp, vK) * smoothstep(1., .93, vK);
  float v = mix(.97, .22, face); v *= 1. - .9 * mix(lines, .1, small); v *= 1. - .9 * smoothstep(1.6, .5, abs(vK - lip + .03) / kp) * step(.4, n3(q * 3. + 5.)) * (1. - small);
  v *= mix(.25, 1., smoothstep(-.02, .3, L)); v = mix(v, .015 + .3 * lines * (1. - face), smoothstep(.02, -.05, L)); vec3 p = normalize(uBack * vN); gl_FragColor = vec4(ink(mix(v, calm(p), smoothstep(0., .8, uMist))).rgb, smoothstep(.35, .05, uMist) * smoothstep(60., 140., uAcross)); }` }), -3)
  // The dial: rings with gaps, sixty small ticks, twelve large ones, and a hand. White with a black edge, so it reads over the pale world too.
  const dial = new THREE.RingGeometry(1.03, 1.98, 160, 1); dial.rotateX(-Math.PI / 2)
  add(dial, mat({ side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vQ; varying vec3 vW; void main(){ vQ = vec2(position.x, -position.z); vW = mat3(modelMatrix) * position / length(modelMatrix[0].xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vW; uniform float uHand;
float white, black; // how much of the pixel is line, and how much is line or its edge
void draw(float d, float w, float p, float show){ w = max(w, p * .62); white = max(white, clamp((w - d) / p + .5, 0., 1.) * show); black = max(black, clamp((w + p * 1.5 + .004 - d) / p + .5, 0., 1.) * show); }
void main(){
  float r = length(vQ); vec2 out1 = vQ / r, side = vec2(out1.y, -out1.x), qx = dFdx(vQ), qy = dFdy(vQ); float pr = length(vec2(dot(qx, out1), dot(qy, out1))), pa = length(vec2(dot(qx, side), dot(qy, side))), turn = atan(vQ.x, vQ.y) / 6.2831853, small = smoothstep(900., 200., uAcross);
  white = black = 0.;
  #define GAPS(seed, k) smoothstep(k, k + .03, n3(vec3(out1 * 5., seed)))
  draw(abs(r - 1.27), .0022, pr, GAPS(3.5, .5) * (1. - small)); draw(abs(r - 1.33), .003, pr, GAPS(8.5, .42) * (1. - small)); draw(abs(r - 1.80), .011, pr, GAPS(1.5, .24)); draw(abs(r - 1.855), .0025, pr, GAPS(5.5, .35) * (1. - small)); draw(abs(r - 1.93), .0035, pr, GAPS(11.5, .45));
  float d5 = abs(fract(turn * 60. + .5) - .5) / 60. * 6.2831853 * r, d12 = abs(fract(turn * 12. + .5) - .5) / 12. * 6.2831853 * r, top = step(abs(turn), .03);
  draw(max(d5 / pa - .005 / pa, (abs(r - 1.75) - .04) / pr), 0., 1., 1. - small); draw(max((d12 - mix(.020, .034, top)) / pa, (abs(r - 1.66) - .13) / pr), 0., 1., 1.);
  float ch = cos(uHand), sh = sin(uHand); vec2 h = vec2(ch * vQ.x - sh * vQ.y, ch * vQ.y + sh * vQ.x); float ph = length(vec2(length(qx), length(qy))) * .75, f = clamp((h.y - 1.05) / .74, 0., 1.);
  draw(max((abs(h.x) - mix(.050, .014, f)) / ph, (abs(h.y - 1.42) - .37) / ph), 0., 1., 1.);
  float b = dot(vW, uSun), shaded = step(b, 0.) * smoothstep(1.01, .99, sqrt(max(dot(vW, vW) - b * b, 0.))), near = smoothstep(.12, .5, length(vW - uEye));
  float v = white / max(black, 1e-3) * mix(.95, .3, shaded); gl_FragColor = vec4(ink(v).rgb, black * near * (1. - smoothstep(.0, .7, uMist)) * smoothstep(12., 40., uAcross));
}` }), 1)
  const years = {
    mesh, u, turnTime: 14,
    face(to, { lean = 0.7, roll = -0.3 } = {}) { const z = to.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x), axis = y.applyAxisAngle(z, roll).multiplyScalar(Math.cos(lean)).addScaledVector(z, Math.sin(lean)); aimAt(mesh, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), axis, z.clone().negate()); return years },
    update(t) { u.uTime.value = t; u.uHand.value = ((t / years.turnTime) % 1) * TAU },
  }
  return years.face(new THREE.Vector3(0, 0, 1))
}

// ───────────────────────────── Demo ─────────────────────────────

/** which=earth, years or both. px: how many pixels across. sun=front or back. view=horizon: Earth as the ground below. mist, turn: as in the film. go: fly at them, in radii a second. at: seconds are the file's. */
export function demo({ scene, camera, view, renderer, params }) {
  const num = (k, d) => (params[k] === undefined ? d : +params[k]), t0 = performance.now(), earth = makeEarth(), t1 = performance.now(), years = makeYears(), t2 = performance.now(), size = renderer.getDrawingBufferSize(new THREE.Vector2()); console.info('earth', Math.round(t1 - t0), 'ms, the years', Math.round(t2 - t1), 'ms')
  const which = params.which || 'both' /* 'none' leaves the picture empty, to time the rest */, sun = new THREE.Vector3(...(params.sun === 'back' ? [0.75, 0.3, -0.6] : params.sun === 'main' ? [-0.85, 0.45, -0.35] : [-0.55, 0.5, 0.75])).normalize(), R = 300; camera.near = 0.4; camera.far = 9000; camera.updateProjectionMatrix()
  for (const w of [earth, years]) { w.u.uSun.value.copy(sun); w.u.uMist.value = num('mist', 0); w.mesh.scale.setScalar(R); if (which === 'both' || (which !== 'none' && w === (which === 'years' ? years : earth))) scene.add(w.mesh) }
  if (params.view === 'horizon') { earth.mesh.scale.setScalar(420); earth.mesh.position.set(0, -670, 0); earth.horizon(undefined, num('ahead', 0.5)); camera.position.set(0, 0, 0); camera.rotation.set(num('pitch', -0.75), 0, 0) } else {
    const px = num('px', 700), f = size.y / 2 / Math.tan((camera.fov * Math.PI) / 360), far = params.far ? num('far', 1.02) * R : R * Math.hypot(1, (2 * f) / px), gap = which === 'both' ? (far * px * num('gap', 1.75)) / f / 2 : 0
    earth.mesh.position.set(-gap, 0, -far); years.mesh.position.set(gap, 0, -far); if (which !== 'both') camera.position.x = num('x', 0) * R }
  const come = num('go', 0); if (params.turn) earth.turn = num('turn', 0)
  return { update(t) { renderer.info.reset(); earth.update(t); years.update(t); camera.position.z = -come * R * t }, render: () => view.render(scene, camera) }
}
