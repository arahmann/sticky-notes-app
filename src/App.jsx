import { useState, useEffect, useRef } from 'react';

function App() {
  const [notes, setNotes] = useState(() => {
    const saved = localStorage.getItem('notes');
    return saved ? JSON.parse(saved) : [];
  });

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [isInputExpanded, setIsInputExpanded] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const recognitionRef = useRef(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const synthRef = useRef(window.speechSynthesis);

  useEffect(() => {
    localStorage.setItem('notes', JSON.stringify(notes));
  }, [notes]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) recognitionRef.current.abort();
      if (synthRef.current) synthRef.current.cancel();
    };
  }, []);

  const noteColors = [
    'bg-white border-gray-200',
    'bg-yellow-50 border-yellow-200',
    'bg-green-50 border-green-200',
    'bg-blue-50 border-blue-200',
    'bg-purple-50 border-purple-200',
    'bg-pink-50 border-pink-200',
    'bg-orange-50 border-orange-200',
  ];

  const getRandomColor = () => noteColors[Math.floor(Math.random() * noteColors.length)];

  const formatDate = (isoString) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffMin < 1440) return `${Math.floor(diffMin / 60)} hr ago`;
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  const saveNote = () => {
    const trimmedBody = body.trim();
    const trimmedTitle = title.trim();
    if (!trimmedBody && !trimmedTitle) return;

    const now = new Date().toISOString();

    if (editingNoteId !== null) {
      // Update existing note
      setNotes((prev) =>
        prev.map((note) =>
          note.id === editingNoteId
            ? { ...note, title: trimmedTitle, body: trimmedBody, updatedAt: now }
            : note
        )
      );
    } else {
      // Create new note
      const newNote = {
        id: Date.now(),
        title: trimmedTitle,
        body: trimmedBody,
        color: getRandomColor(),
        createdAt: now,
        updatedAt: now, // same as created initially
      };
      setNotes((prev) => [newNote, ...prev]);
    }

    setTitle('');
    setBody('');
    setIsInputExpanded(false);
    setEditingNoteId(null);
  };

  const startEditing = (note) => {
    setTitle(note.title || '');
    setBody(note.body || '');
    setIsInputExpanded(true);
    setEditingNoteId(note.id);
  };

  const cancelEdit = () => {
    setTitle('');
    setBody('');
    setIsInputExpanded(false);
    setEditingNoteId(null);
    if (isListening) toggleListening();
    if (isSpeaking) stopSpeaking();
  };

  const deleteNote = (id) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
    if (editingNoteId === id) {
      cancelEdit();
    }
  };

  const speak = (text) => {
    if (!('speechSynthesis' in window)) {
      alert("Text-to-speech not supported in this browser.\nBest in Chrome/Edge.");
      return;
    }

    synthRef.current.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    const voices = synthRef.current.getVoices();
    const naturalVoice = voices.find(v => v.name.includes('Google') || v.name.includes('Natural') || v.lang === 'en-US');
    if (naturalVoice) utterance.voice = naturalVoice;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (e) => {
      console.error('TTS error:', e);
      setIsSpeaking(false);
    };

    setIsSpeaking(true);
    synthRef.current.speak(utterance);
  };

  const stopSpeaking = () => {
    synthRef.current.cancel();
    setIsSpeaking(false);
  };

  const startRecognition = () => {
    if (!('SpeechRecognition' in window) && !('webkitSpeechRecognition' in window)) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognitionRef.current = recognition;

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.lang = 'en-US';

    if ('SpeechGrammarList' in window) {
      const grammarList = new window.SpeechGrammarList();
      const taskPhrases = [
        'week #',
        'week 1', 'week 2', 'week 3', 'week 4', 'week 5',
        'task', 'assignment', 'todo', 'to do', 'project',
        'meeting', 'note', 'reminder', 'deadline'
      ];
      taskPhrases.forEach(phrase => grammarList.addFromString(`"${phrase}"`, 1.0));
      recognition.grammars = grammarList;
    }

    recognition.onresult = (event) => {
      let final = '';
      let interim = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcript + ' ';
        } else {
          interim = transcript;
        }
      }

      if (final) setBody((prev) => prev + final);
      setInterimTranscript(interim);
    };

    recognition.onerror = (event) => {
      console.error('Speech error:', event.error);
      let msg = 'Voice error';
      if (event.error === 'no-speech') msg = 'No speech – speak louder?';
      else if (event.error === 'not-allowed') msg = 'Mic permission denied';
      else if (event.error === 'network') msg = 'Network/VPN issue?';
      else msg += `: ${event.error}`;
      alert(msg);
      setIsListening(false);
    };

    recognition.onend = () => {
      if (isListening && recognitionRef.current) {
        recognition.start();
      } else {
        setIsListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
      }
    };

    setInterimTranscript('Listening...');
    recognition.start();
  };

  const toggleListening = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setInterimTranscript('');
      return;
    }

    setIsInputExpanded(true);
    setIsListening(true);
    startRecognition();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      saveNote();
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 pt-8">
      <h1 className="text-3xl sm:text-4xl font-bold text-center mb-10 text-gray-800">
        Notes
      </h1>

      <div className="mx-auto max-w-2xl mb-12">
        <div className="bg-white rounded-2xl shadow-md border border-gray-200 overflow-hidden">
          {isInputExpanded ? (
            <div className="p-4">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title"
                className="w-full text-lg font-medium outline-none mb-3 placeholder:text-gray-400"
              />

              <div className="relative">
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Take a note..."
                  className="w-full min-h-[80px] outline-none resize-none text-base leading-relaxed placeholder:text-gray-400 pr-10"
                  rows={isListening ? 5 : 3}
                />
                {interimTranscript && (
                  <div className="absolute bottom-2 right-3 left-3 text-sm text-gray-500 italic pointer-events-none">
                    {interimTranscript}…
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between mt-4 text-gray-600 flex-wrap gap-3">
                <div className="flex gap-4">
                  <button
                    onClick={toggleListening}
                    title={isListening ? 'Stop listening' : 'Voice input'}
                    className={`p-2 rounded-full transition-colors ${
                      isListening ? 'bg-red-100 text-red-600 animate-pulse' : 'hover:bg-gray-100'
                    }`}
                  >
                    <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                      <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.44 6 6.93V21h2v-3.07c3.39-.49 6-3.4 6-6.93h-2z" />
                    </svg>
                  </button>

                  {body.trim() && (
                    <button
                      onClick={() => isSpeaking ? stopSpeaking() : speak(body)}
                      title={isSpeaking ? 'Stop reading' : 'Read aloud current note'}
                      className={`p-2 rounded-full transition-colors ${
                        isSpeaking ? 'bg-green-100 text-green-700 animate-pulse' : 'hover:bg-gray-100'
                      }`}
                    >
                      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
                      </svg>
                    </button>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={cancelEdit}
                    className="text-sm text-gray-600 hover:text-gray-900"
                  >
                    Close
                  </button>
                  <button
                    onClick={saveNote}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                  >
                    {editingNoteId !== null ? 'Update' : 'Save'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div
              onClick={() => {
                setTitle('');
                setBody('');
                setEditingNoteId(null);
                setIsInputExpanded(true);
              }}
              className="py-4 px-5 text-gray-500 cursor-text hover:bg-gray-50 transition"
            >
              Take a note...
            </div>
          )}
        </div>
      </div>

      <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 space-y-6">
        {notes.map((note) => {
          const createdStr = formatDate(note.createdAt);
          const updatedStr = note.updatedAt !== note.createdAt ? formatDate(note.updatedAt) : null;

          return (
            <div
              key={note.id}
              onClick={() => startEditing(note)}
              className={`break-inside-avoid mb-6 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 border ${note.color} group relative overflow-hidden cursor-pointer`}
            >
              <div className="p-5">
                {note.title && (
                  <h3 className="font-medium text-lg mb-2 text-gray-900">{note.title}</h3>
                )}
                <p className="whitespace-pre-wrap text-gray-800 leading-relaxed text-[15px] mb-3">
                  {note.body}
                </p>

                {/* Timestamp display */}
                <div className="text-xs text-gray-500 mt-2">
                  {updatedStr ? (
                    <>Created {createdStr} • Edited {updatedStr}</>
                  ) : (
                    <>Created {createdStr}</>
                  )}
                </div>
              </div>

              <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    speak(`${note.title ? note.title + '. ' : ''}${note.body}`);
                  }}
                  title="Read aloud"
                  className="text-gray-600 hover:text-green-600 text-2xl leading-none"
                >
                  🔊
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteNote(note.id);
                  }}
                  className="text-gray-500 hover:text-red-600 text-2xl font-bold leading-none"
                  title="Delete"
                >
                  ×
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {notes.length === 0 && !isInputExpanded && (
        <div className="text-center text-gray-500 mt-20 text-lg">
          Your notes will appear here
        </div>
      )}
    </div>
  );
}

export default App;