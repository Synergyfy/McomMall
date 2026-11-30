export const uploadFile = async (
  file: File,
  folder?: string,
): Promise<{ secure_url: string, public_id: string }> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(
    folder ? `/api/upload/${encodeURIComponent(folder)}` : '/api/upload',
    {
      method: 'POST',
      body: formData,
    },
  );

  if (!response.ok) {
    let message = 'File upload failed';
    try {
      const body = await response.json();
      if (body?.error) message = body.error;
    } catch {
      // Keep the generic message when the body is not JSON.
    }
    throw new Error(message);
  }

  const data = await response.json();
  return data;
};
