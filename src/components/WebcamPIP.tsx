import { forwardRef } from 'react';
import type { HandTrackingStatus } from '../hooks/useHandTracking';

type Props = {
  status: HandTrackingStatus;
  canvasRef: React.RefObject<HTMLCanvasElement>;
};

const WebcamPIP = forwardRef<HTMLVideoElement, Props>(function WebcamPIP(
  { status, canvasRef },
  videoRef,
) {
  const tone =
    status === 'running'
      ? 'ok'
      : status.startsWith('error:')
        ? 'error'
        : 'loading';
  const label = status.startsWith('error:') ? status.slice(7).trim() : status;

  return (
    <div className="pip">
      <video ref={videoRef} playsInline muted className="pip-video" />
      <canvas ref={canvasRef} className="pip-canvas" />
      <div className={`pip-pill pip-pill--${tone}`}>
        <span className="pip-dot" />
        <span className="pip-label">{label}</span>
      </div>
    </div>
  );
});

export default WebcamPIP;
