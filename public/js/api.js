// API Utility for making requests through the proxy
export async function apiRequest(endpoint, options = {}) {
    const proxyUrl = '/api'; // This will be handled by our proxy
    const url = `${proxyUrl}${endpoint}`;
    
    try {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
            credentials: 'same-origin',
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`API request failed: ${response.status} - ${error}`);
        }

        return await response.json();
    } catch (error) {
        console.error('API request error:', error);
        throw error;
    }
}

// Example usage:
/*
// GET request
try {
    const data = await apiRequest('/some/endpoint');
    console.log(data);
} catch (error) {
    // Handle error
}

// POST request
try {
    const result = await apiRequest('/some/endpoint', {
        method: 'POST',
        body: JSON.stringify({ key: 'value' })
    });
    console.log(result);
} catch (error) {
    // Handle error
}
*/
