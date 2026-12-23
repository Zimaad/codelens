import { Component, lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import Landing from './pages/Landing';

const Explore = lazy(() => import('./pages/Explore'));

/** A new repository starts from a clean page, with nothing carried over from the last one. */
function ExploreRoute() {
  const { owner, repo } = useParams();
  return <Explore key={`${owner}/${repo}`} owner={owner} repo={repo} />;
}

/** A fault in one view shows a way out instead of an empty page. */
class Catch extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="problem">
        <h1>Something broke on this page.</h1>
        <p>Reloading usually fixes it.</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>Reload</button>
        <a className="plain" href="/">Go to the start</a>
      </main>
    );
  }
}

export default function App() {
  return (
    <Catch>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/:owner/:repo" element={<ExploreRoute />} />
          {/* Addresses from the first version, and anything unknown. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Catch>
  );
}
