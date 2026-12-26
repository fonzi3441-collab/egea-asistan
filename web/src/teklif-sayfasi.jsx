// teklif.html: müşteriye giden link. Teklifin kimliği adresin # sonrasındadır.
import './stil/musteri.css';
import { render } from 'preact';
import { MusteriTeklifi } from './ui/MusteriTeklifi.jsx';

const kok = document.getElementById('teklif');
const ciz = () => render(<MusteriTeklifi id={window.location.hash.slice(1)} />, kok);
window.addEventListener('hashchange', ciz);
ciz();
