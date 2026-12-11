import { useEffect, useMemo, useRef, useState } from 'react';

// AI #1: an image model YOU train in Teachable Machine (classes such as Clear / Hazy / Smoggy).
// Export it as TensorFlow.js and put model.json, metadata.json and weights.bin in client/public/model/.
// The TensorFlow.js + Teachable Machine scripts are heavy (about 1 MB), so they load only when someone
// actually clicks "Classify sky photo" instead of slowing down every page view.
const TF = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@1.3.1/dist/tf.min.js';
const TM = 'https://cdn.jsdelivr.net/npm/@teachablemachine/image@0.8/dist/teachablemachine-image.min.js';
const loadScript = (src) => new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Could not load ' + src));
  document.head.appendChild(s);
});
let libs = null;
const loadLibs = () => (libs ??= loadScript(TF).then(() => loadScript(TM)).catch((e) => { libs = null; throw e; }));
let modelPromise = null;
export const loadModel = () => (modelPromise ??= loadLibs().then(() => window.tmImage.load('/model/model.json', '/model/metadata.json')).catch((e) => { modelPromise = null; throw e; }));

export default function SkyCheck({ file, onResult }) {
  const img = useRef(null);
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const [state, setState] = useState({ busy: false, result: null, error: '' });

  useEffect(() => { setState({ busy: false, result: null, error: '' }); onResult(null); }, [file]); // eslint-disable-line

  if (!file) return null;

  async function run() {
    setState({ busy: true, result: null, error: '' });
    try {
      const model = await loadModel();
      const preds = (await model.predict(img.current)).sort((a, b) => b.probability - a.probability);
      const top = { label: preds[0].className, confidence: Number(preds[0].probability.toFixed(3)) };
      setState({ busy: false, result: { ...top, all: preds }, error: '' });
      onResult(top);
    } catch {
      modelPromise = null;
      setState({ busy: false, result: null, error: 'Could not load the sky model. Export your Teachable Machine model into client/public/model/ (see README).' });
    }
  }

  return (
    <div className="skycheck">
      <img ref={img} src={url} alt="Selected sky photo" />
      <div>
        <button type="button" className="ghost" onClick={run} disabled={state.busy}>{state.busy ? 'Classifying…' : 'Classify sky photo'}</button>
        {state.error && <p className="error">{state.error}</p>}
        {state.result && (
          <ul className="probs">
            {state.result.all.map((p) => (
              <li key={p.className}>
                <span>{p.className}</span>
                <meter min="0" max="1" value={p.probability} />
                <span>{Math.round(p.probability * 100)}%</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
