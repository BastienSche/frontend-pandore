import { useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from '../state/toast.jsx';

/**
 * Le formulaire de retour (POST /feedback) : un sujet, un message, une capture facultative.
 * Sur la page Contact en entier ; sur l'accueil en version courte (`compact`), comme sur le Kloud d'origine.
 */
export default function Feedback({ compact = false }) {
  const toast = useToast();
  const [form, setForm] = useState({ title: '', description: '', image: null });
  const [sent, setSent] = useState(false);
  const submit = (e) => {
    e.preventDefault();
    if (form.image && form.image.size > 8 * 1024 * 1024) return toast.fail('Image trop lourde (8 Mo maximum)');
    return api.post('/feedback', form).then(() => setSent(true)).catch(toast.fail);
  };
  if (sent) {
    return (
      <div className="encart">
        <p>Message bien reçu, merci. On revient vers toi si besoin.</p>
        <button type="button" className="pill fil" onClick={() => (setForm({ title: '', description: '', image: null }), setSent(false))}>Envoyer un autre message</button>
      </div>
    );
  }
  const id = compact ? 'fbc' : 'fb';
  return (
    <form className="formulaire" onSubmit={submit}>
      <label className="champ-bloc" htmlFor={`${id}-title`}><span>Sujet</span>
        <input className="saisie" id={`${id}-title`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={180} placeholder={compact ? 'Une idée, un bug, un mot…' : 'Ex. : achat non reçu'} />
      </label>
      <label className="champ-bloc" htmlFor={`${id}-desc`}><span>{compact ? 'Ton message' : 'Description'}</span>
        <textarea className="saisie" id={`${id}-desc`} rows={compact ? 3 : 6} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required maxLength={6000} placeholder={compact ? 'Ce qui te plaît, ce qui manque, ce qui coince.' : 'Compte e-mail, titre concerné, ce que tu as fait, ce que tu vois…'} />
      </label>
      {!compact && (
        <label className="champ-bloc" htmlFor={`${id}-image`}><span>Image (facultatif, 8 Mo maximum)</span>
          <input className="saisie" id={`${id}-image`} type="file" accept="image/*" onChange={(e) => setForm({ ...form, image: e.target.files[0] || null })} />
        </label>
      )}
      <button type="submit" className={`pill plein ${compact ? '' : 'large'}`}>Envoyer</button>
    </form>
  );
}
