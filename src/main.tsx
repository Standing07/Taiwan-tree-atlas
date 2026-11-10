import React from 'react';
import ReactDOM from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router-dom';
import Home from './pages/Home';
import TreePage from './pages/TreePage';
import RoadPage from './pages/RoadPage';
import RoutePage from './pages/RoutePage';
import './index.css';

// 用 hash router：純靜態主機（Cloudflare Workers 靜態檔案）不需額外 rewrite 設定，分享連結也穩。
const router = createHashRouter([
  { path: '/', element: <Home /> },
  { path: '/tree/:id', element: <TreePage /> },
  { path: '/road/:cityKey/:road', element: <RoadPage /> },
  { path: '/route', element: <RoutePage /> },
]);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
