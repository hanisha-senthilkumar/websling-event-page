import React, { useEffect, useRef } from 'react';
import { Navigate } from 'react-router-dom';
import { useToast } from './ToastContext';

export default function ProtectedRoute({ user, children }) {
  const toast = useToast();
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (!user && !notifiedRef.current) {
      notifiedRef.current = true;
      toast.info('Please log in to continue.');
    }
    if (user) {
      notifiedRef.current = false;
    }
  }, [user, toast]);

  if (!user) {
    return <Navigate to="/" replace />;
  }

  return children;
}
