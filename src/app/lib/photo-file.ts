const SIZE = 320;
const MAX_FILE = 20 * 1024 * 1024;

/** Crops a picture to a square and shrinks it. Redrawing it also drops hidden details such as where it was taken. */
export async function preparePhoto(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new Error("Choose a picture smaller than 20 MB.");
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("This file couldn't be opened as a picture. Try a JPG or PNG.");
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser couldn't prepare the picture.");
  // JPEG has no transparency, so see-through areas become white.
  context.fillStyle = "white";
  context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = "high";
  const side = Math.min(picture.width, picture.height);
  context.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}
