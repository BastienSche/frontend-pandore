import { Component } from 'react';

/**
 * Garde-fou autour des scènes 3D : si leur code ne se télécharge pas ou plante, on affiche `fallback`
 * (la version légère) au lieu d'une page blanche.
 */
export default class Safe extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('Scène 3D abandonnée :', error?.message || error);
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? this.props.fallback ?? null : this.props.children;
  }
}
