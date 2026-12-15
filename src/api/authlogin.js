import api from "./axiosInstance";
import { setAuthSession } from "../utils/tokenHelper";

export const authLogin = async (url, data) => {
    try {
        console.log("API received data:", url, data);
        const response = await api.post(`/SignIn${url}`, data);

        // If staff requires Admin OTP verification
        if (response.data?.status === "OTP_REQUIRED") {
            return response.data;
        }

        setAuthSession(response.data || {});
        return response.data;
    } catch (error) {
        console.error("Login error:", error);
        throw error;
    }
};

export const verifyStaffLoginOtp = async (sessionId, otp) => {
    const response = await api.post("/SignIn/Staff/VerifyOtp", { sessionId, otp });
    if (response.data?.token) {
        setAuthSession({ ...(response.data || {}), role: response.data?.role || "STAFF" });
    }
    return response.data;
};

export const resendStaffLoginOtp = async (sessionId) => {
    const response = await api.post("/SignIn/Staff/ResendOtp", { sessionId });
    return response.data;
};

export const sendForgotPasswordOtp = async (email) => {
    const response = await api.post("/SignIn/ForgotPassword/SendOtp", { email });
    return response.data;
};

export const verifyAndResetPassword = async (email, otp, newPassword) => {
    const response = await api.post("/SignIn/ForgotPassword/VerifyAndReset", { email, otp, newPassword });
    return response.data;
};
