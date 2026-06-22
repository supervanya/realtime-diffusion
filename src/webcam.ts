export interface WebcamHandle {
  video: HTMLVideoElement;
  stream: MediaStream;
}

/**
 * Start (or restart) the webcam on a given device and attach it to `video`.
 * Resolves once the video has real dimensions and is playing.
 */
export async function startWebcam(
  video: HTMLVideoElement,
  deviceId?: string,
): Promise<WebcamHandle> {
  // Tear down any previous stream so switching cameras releases the old one.
  const previous = video.srcObject as MediaStream | null;
  previous?.getTracks().forEach((track) => track.stop());

  const constraints: MediaStreamConstraints = {
    audio: false,
    video: deviceId
      ? { deviceId: { exact: deviceId } }
      : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
  };

  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  video.srcObject = stream;
  await video.play();

  if (video.videoWidth === 0) {
    await new Promise<void>((resolve) => {
      video.addEventListener("loadedmetadata", () => resolve(), { once: true });
    });
  }

  return { video, stream };
}

/**
 * Start a screen/window/tab capture and attach it to `video`. The browser shows
 * its own picker for choosing the specific surface. Resolves once the video has
 * real dimensions and is playing.
 */
export async function startScreenShare(video: HTMLVideoElement): Promise<WebcamHandle> {
  // Tear down any previous stream so switching sources releases the old one.
  const previous = video.srcObject as MediaStream | null;
  previous?.getTracks().forEach((track) => track.stop());

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });
  video.srcObject = stream;
  await video.play();

  if (video.videoWidth === 0) {
    await new Promise<void>((resolve) => {
      video.addEventListener("loadedmetadata", () => resolve(), { once: true });
    });
  }

  return { video, stream };
}

/**
 * List available video input devices. Labels are only populated after the user
 * has granted camera permission, so call this after `startWebcam`.
 */
export async function listCameras(): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === "videoinput");
}
