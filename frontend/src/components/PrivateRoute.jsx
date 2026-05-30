import React from 'react';
import { Navigate } from 'react-router-dom';

const PrivateRoute = ({ children }) => {
    // Simple check for user in session storage
    const user = sessionStorage.getItem('user');
    
    if (!user) {
        return <Navigate to="/login" replace />;
    }
    
    return children;
};

export default PrivateRoute;