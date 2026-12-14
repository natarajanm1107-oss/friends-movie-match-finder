
const API_BASE_URL = "http://127.0.0.1:5000";

export async function testBackend() {
  const response = await fetch(`${API_BASE_URL}/`);

  if (!response.ok) {
    throw new Error("Backend connection failed");
  }

  return response.json();
}
