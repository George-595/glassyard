/* A photo made ready to read: at most 1280 px on its long side, as a JPEG. That bounds what a read costs,
   and drawing it again leaves behind the place and time a phone writes into its photos. */
const LONG_SIDE = 1280;
const THUMB_SIDE = 120;

export interface ReadyPhoto {
  /** For the page. */
  url: string;
  /** For the API: base64, no `data:` prefix. */
  base64: string;
  /** A tiny copy to keep with a saved item. */
  thumb: string;
}

export const fitWithin = (width: number, height: number, side: number) => {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
};

function draw(image: ImageBitmap, side: number, quality: number): string {
  const size = fitWithin(image.width, image.height, side);
  const canvas = Object.assign(document.createElement('canvas'), size);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot prepare the photo.');
  // a see-through picture would turn black as a JPEG
  context.fillStyle = 'white';
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(image, 0, 0, size.width, size.height);
  return canvas.toDataURL('image/jpeg', quality);
}

/** Throws when the browser cannot open the file as a picture. */
export async function shrinkPhoto(file: Blob): Promise<ReadyPhoto> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const url = draw(image, LONG_SIDE, 0.85);
    return {
      url,
      base64: url.slice(url.indexOf(',') + 1),
      thumb: draw(image, THUMB_SIDE, 0.7),
    };
  } finally {
    image.close();
  }
}
