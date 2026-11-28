export async function downloadStreamlitDeploymentBundle() {
  const response = await fetch('/api/streamlit-bundle');
  if (!response.ok) {
    throw new Error('Could not generate Streamlit deployment bundle.');
  }
  const bundle = await response.json();
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'streamlit_community_cloud_files.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
