import './styles.css';
import { ConstellationBackground } from './constellation/ConstellationBackground.js';

const container = document.getElementById('canvas-container');
const constellation = new ConstellationBackground(container);

if (import.meta.hot) {
  import.meta.hot.dispose(() => constellation.dispose());
}