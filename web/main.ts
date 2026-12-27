import './styles.css';
import { mountPublishDesk } from './desk.js';
import { McpAppTransport } from './transport.js';

const rootEl = document.getElementById('app');
if (!rootEl) {
  throw new Error('Missing #app mount point');
}

mountPublishDesk(rootEl, new McpAppTransport(), {
  showLocaleToggle: true,
});
