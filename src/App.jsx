import { Navigate, Route, Routes } from "react-router-dom";
import CheckoutPage from "./pages/CheckoutPage.jsx";
import StaffPage from "./pages/StaffPage.jsx";
import UserPage from "./pages/UserPage.jsx";
import LoginPage from "./pages/LoginPage.jsx"; // Impor LoginPage
import PrivateRoute from "./components/PrivateRoute.jsx"; // Impor PrivateRoute
import { AuthProvider } from "./context/AuthContext.jsx"; // Impor AuthProvider

const App = () => (
  // Bungkus seluruh Routes dengan AuthProvider
  <AuthProvider>
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Routes>
        {/* Rute publik */}
        <Route path="/" element={<UserPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/login" element={<LoginPage />} />

        {/* Rute privat untuk staff */}
        <Route
          path="/staff"
          element={
            <PrivateRoute>
              {" "}
              {/* Ganti nama komponen */}
              <StaffPage />
            </PrivateRoute>
          }
        />

        {/* Fallback route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  </AuthProvider>
);

export default App;
