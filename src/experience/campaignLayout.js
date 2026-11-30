// These positions are shared by both fragrances. Reject an unsuitable portrait
// rather than moving campaign artwork into a different layout for each guest.
export const campaignArtwork = {
  title: {x:.045,y:.06,width:.37,height:.13},
  bottle: {x:.055,y:.63,width:.29,height:.32},
};

export function campaignLayout(faces) {
  if (!faces?.length) throw new Error("Could not verify face-safe artwork placement. Please try another portrait.");
  const clear = rect => faces.every(face =>
    rect.x + rect.width < face.x - .035 || rect.x > face.x + face.width + .035 ||
    rect.y + rect.height < face.y - Math.max(.045,face.height*.5) || rect.y > face.y + face.height + .045);
  if (!clear(campaignArtwork.title) || !clear(campaignArtwork.bottle))
    throw new Error("The AI placed a face inside the fixed campaign artwork margins. Please generate again.");
  return campaignArtwork;
}
