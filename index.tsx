/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleGenAI, Modality, Part } from "@google/genai";

const funnyLoadingTexts = [
  "Teaching the AI to stay inside the lines...",
  "Sharpening the digital crayons...",
  "Convincing your pet to hold still for the portrait...",
  "Searching for the perfect crayon color... not 'treat-beggar beige'...",
  "Uncrinkling the virtual paper...",
  "Asking the AI if it's a good boy/girl...",
  "Fetching the best pixels...",
  "Finding where we parked the art supplies...",
];

const App = () => {
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [latestImage, setLatestImage] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [funnyMessage, setFunnyMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [currentHistoryIndex, setCurrentHistoryIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadingTimeoutRef = useRef<number | null>(null);

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
  
  const modalImage = isModalOpen && currentHistoryIndex !== null ? history[currentHistoryIndex] : null;

  const generateCrayonDrawing = useCallback(async (image: { base64: string; mimeType: string }) => {
    const imagePart: Part = {
      inlineData: {
        data: image.base64,
        mimeType: image.mimeType,
      },
    };

    const textPart: Part = {
      text: "First, perfectly isolate the pet from its background, making the background completely transparent. Then, redraw only the pet in the style of a child's crayon drawing. The drawing must use ONLY crayon as the medium. The drawing must be on a completely flat, smooth, undamaged piece of paper with no folds or crinkles. The texture should appear waxy and uneven, characteristic of real crayons. The final image should look like this physical crayon drawing was scanned by a high-resolution photo scanner, preserving the paper and crayon texture.",
    };

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: { parts: [imagePart, textPart] },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    let foundImage = false;
    const candidate = response.candidates?.[0];

    if (candidate) {
        for (const part of candidate.content?.parts || []) {
          if (part.inlineData) {
            const newImageBase64 = part.inlineData.data;
            const newImageUrl = `data:${part.inlineData.mimeType};base64,${newImageBase64}`;
            setLatestImage(newImageUrl);
            setHistory(prev => [newImageUrl, ...prev]);
            foundImage = true;
            break;
          }
        }
    }

    if (!foundImage) {
      let detail = "The AI did not return a crayon drawing.";
      if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
          detail = `Generation stopped. Reason: ${candidate.finishReason}.`;
      } else if (!candidate) {
          detail = "The AI response was empty. This might be due to a safety block or network issue."
      }
      throw new Error(`${detail} Please try again.`);
    }
  }, [ai.models]);

  const startLoadingSequence = () => {
    setIsLoading(true);
    setError(null);
    setLatestImage(null);
    setFunnyMessage(funnyLoadingTexts[Math.floor(Math.random() * funnyLoadingTexts.length)]);
    setLoadingMessage("Removing background...");

    if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
    }
    loadingTimeoutRef.current = window.setTimeout(() => {
        setLoadingMessage("Creating crayon drawing...");
    }, 1500);
  };

  const stopLoadingSequence = () => {
    setIsLoading(false);
    setLoadingMessage("");
    setFunnyMessage("");
    if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
        loadingTimeoutRef.current = null;
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const result = reader.result as string;
        setOriginalImage(result);
        
        startLoadingSequence();
        
        const [mimePart, base64Part] = result.split(';base64,');
        const mimeType = mimePart.split(':')[1];
        const originalImageData = { base64: base64Part, mimeType };

        await generateCrayonDrawing(originalImageData);

      } catch (e) {
          const errorMessage = e instanceof Error ? e.message : "An unknown error occurred.";
          setError(`Processing failed. ${errorMessage}`);
          console.error(e);
      } finally {
          stopLoadingSequence();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReroll = async () => {
    if (originalImage) {
      try {
        startLoadingSequence();

        const [mimePart, base64Part] = originalImage.split(';base64,');
        const mimeType = mimePart.split(':')[1];
        const originalImageData = { base64: base64Part, mimeType };
      
        await generateCrayonDrawing(originalImageData);
      } catch (e) {
          const errorMessage = e instanceof Error ? e.message : "An unknown error occurred.";
          setError(`Failed to generate drawing. ${errorMessage}`);
          console.error(e);
      } finally {
          stopLoadingSequence();
      }
    }
  };

  const handleClear = () => {
    setOriginalImage(null);
    setLatestImage(null);
    setError(null);
    if(fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };
  
  const triggerFileUpload = () => {
      fileInputRef.current?.click();
  };

  const handleDownload = (imageUrl: string | null) => {
    if (!imageUrl) return;
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `pet-crayon-drawing-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const handleDeleteHistoryItem = (indexToDelete: number) => {
    const imageToDelete = history[indexToDelete];
    const newHistory = history.filter((_, index) => index !== indexToDelete);
    setHistory(newHistory);
    
    if (latestImage === imageToDelete) {
        setLatestImage(newHistory.length > 0 ? newHistory[0] : null);
    }
  };

  const openModal = (index: number) => {
    if (index >= 0 && index < history.length) {
      setCurrentHistoryIndex(index);
      setIsModalOpen(true);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setCurrentHistoryIndex(null);
  };
  
  const showNextImage = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (currentHistoryIndex !== null) {
      const nextIndex = (currentHistoryIndex + 1) % history.length;
      setCurrentHistoryIndex(nextIndex);
    }
  }, [currentHistoryIndex, history.length]);

  const showPrevImage = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (currentHistoryIndex !== null) {
      const prevIndex = (currentHistoryIndex - 1 + history.length) % history.length;
      setCurrentHistoryIndex(prevIndex);
    }
  }, [currentHistoryIndex, history.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (!isModalOpen) return;
        if (e.key === 'ArrowRight') {
            showNextImage();
        } else if (e.key === 'ArrowLeft') {
            showPrevImage();
        } else if (e.key === 'Escape') {
            closeModal();
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, showNextImage, showPrevImage]);


  return (
    <div className="container">
      {isModalOpen && modalImage && (
        <div className="modal-overlay" onClick={closeModal}>
          {history.length > 1 && <button onClick={showPrevImage} className="modal-nav-button left" aria-label="Previous image">&#10094;</button>}
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
             <button onClick={closeModal} className="modal-close-button" aria-label="Close image view">&times;</button>
            <img src={modalImage} alt="Enlarged crayon drawing" className="modal-image" />
            <div className="modal-actions">
              <button onClick={() => handleDownload(modalImage)} className="download-button">
                 <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                 Download
              </button>
            </div>
          </div>
          {history.length > 1 && <button onClick={showNextImage} className="modal-nav-button right" aria-label="Next image">&#10095;</button>}
        </div>
      )}

      <header>
        <h1>Pet Crayon-izer 🖍️</h1>
        <p>Turn photos of your furry friends into crayon masterpieces!</p>
      </header>
      
      <main className="main-content">
        {!originalImage && !isLoading && (
          <div className="upload-area">
            <h2>Upload a Pet Photo</h2>
            <button onClick={triggerFileUpload} className="file-input-label">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>
              Choose Image
            </button>
            <input id="file-upload" ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} style={{display: 'none'}} />
          </div>
        )}

        {isLoading && (
          <div className="loading-container">
            <div className="paw-loader" aria-label="Loading content">
              <div className="paw-print">🐾</div>
              <div className="paw-print">🐾</div>
              <div className="paw-print">🐾</div>
              <div className="paw-print">🐾</div>
            </div>
            {loadingMessage && <p className="loading-message">{loadingMessage}</p>}
            {funnyMessage && <p className="funny-message">{funnyMessage}</p>}
          </div>
        )}

        {error && <div className="error-message">{error}</div>}
        
        {!isLoading && originalImage && (
            <div className="results-container">
                <div className="uploaded-image-container">
                    <h3>Your Photo</h3>
                    <img src={originalImage} alt="User uploaded pet" className="preview-image" />
                    <div className="image-actions">
                        <button onClick={triggerFileUpload} className="action-button">Upload New</button>
                        <button onClick={handleClear} className="action-button danger">Clear Image</button>
                    </div>
                     <input id="file-upload-hidden" ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} style={{display: 'none'}} />
                </div>
                {latestImage && (
                    <div className="result-area">
                        <h3>Crayon Drawing</h3>
                        <img src={latestImage} alt="Generated crayon drawing of a pet" className="result-image" onClick={() => openModal(0)} />
                        <div className="result-actions">
                          <button onClick={handleReroll} className="reroll-button" disabled={isLoading}>
                          Reroll ✨
                          </button>
                          <button onClick={() => handleDownload(latestImage)} className="download-button" disabled={!latestImage}>
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
                            Download
                          </button>
                        </div>
                    </div>
                )}
            </div>
        )}
      </main>

      {history.length > 0 && (
        <section className="history-section">
          <h2>Creation History</h2>
          <div className="history-grid">
            {history.map((imgSrc, index) => (
              <div key={index} className="history-item">
                <img
                  src={imgSrc}
                  alt={`History image ${index + 1}`}
                  className="history-thumbnail"
                  onClick={() => openModal(index)}
                  aria-label={`View creation number ${index + 1}`}
                />
                <button
                  className="history-delete-button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteHistoryItem(index);
                  }}
                  aria-label={`Delete creation number ${index + 1}`}
                >
                  &times;
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(<App />);