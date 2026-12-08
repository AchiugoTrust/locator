import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Auth } from './pages/Auth';
import { Captain } from './pages/Captain';
import { Find } from './pages/Find';
import { Home } from './pages/Home';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/signup" element={<Auth mode="signup" />} />
        <Route path="/captain" element={<Captain />} />
        <Route path="/find/:code" element={<Find />} />
      </Routes>
    </BrowserRouter>
  );
}
