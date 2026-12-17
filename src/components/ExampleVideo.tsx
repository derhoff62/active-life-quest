import { useState } from 'react';

/** A demo video player. Derek's clips and the verified form demos live
 * on YouTube (his unlisted uploads since Dec 17, 2026), so a YouTube
 * watch URL renders as an in-app embed and the client never leaves the
 * workout. A plain file URL still plays in a native player. If there
 * is no video, or a file fails to load, show a short honest note
 * instead of a dead player. */
function youtubeId(src: string): string | null {
  const m = src.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
  return m ? m[1] : null;
}

export default function ExampleVideo({ src, label }: { src?: string; label?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <p className="small muted">Example video coming later. Read the steps above for now.</p>;
  }
  const yt = youtubeId(src);
  if (yt) {
    return (
      <>
        <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', maxHeight: 320, borderRadius: 8, overflow: 'hidden', background: '#000' }}>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1`}
            title={label || 'Exercise demo'}
            allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
          />
        </div>
        {label && <p className="small muted">Video: {label}</p>}
      </>
    );
  }
  return (
    <>
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        style={{ width: '100%', maxHeight: 320, borderRadius: 8 }}
        onError={() => setFailed(true)}
      />
      {label && <p className="small muted">Video: {label}</p>}
    </>
  );
}
