import { useEffect, useMemo, useRef, useState } from 'react';

// AI #1: an image model YOU train in Teachable Machine (classes such as Clear / Hazy / Smoggy).
// Export it as TensorFlow.js and put model.json, metadata.json and weights.bin in client/public/model/.
let modelPromise = null;
const loadModel = () => (modelPromise ??= window.tmImage.load('/model/model.json', '/model/metadata.json'));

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
