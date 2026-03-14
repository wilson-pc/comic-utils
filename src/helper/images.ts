export interface ImageFile {
  name: string;
  path: string;
}
export interface ImageBlob {
  name: string;
  blob: Blob;
}
export const getImages = (): ImageFile[] => {
  const images: ImageFile[] = [
    { name: "99991.jpg", path: "/images/99991.jpg" },
    { name: "99992.jpg", path: "/images/99992.jpg" },
    { name: "99993.jpg", path: "/images/99993.jpg" },
    { name: "99994.jpg", path: "/images/99994.jpg" },
    { name: "99995.jpg", path: "/images/99995.jpg" },
    { name: "99996.jpg", path: "/images/99996.jpg" },
    { name: "99997.jpg", path: "/images/99997.jpg" },
  ];

  return images;
};

export const getRandomImage = async (): Promise<ImageBlob> => {
  const images = getImages();
  const randomIndex = Math.floor(Math.random() * images.length);
  const selectedImage = images[randomIndex];

  const response = await fetch(selectedImage.path);
  const blob = await response.blob();

  return {
    name: selectedImage.name,
    blob: blob,
  };
};
