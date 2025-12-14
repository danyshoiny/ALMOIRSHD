// Global variables
let API_KEY = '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';
let conversationHistory = [];
let synthesis = window.speechSynthesis;
let arabicVoice = null;

// Voice Recognition
let recognition = null;
let isRecording = false;
let isProcessing = false;
let isSpeaking = false;

// DOM Elements
const messagesContainer = document.getElementById('messages');
const voiceBtn = document.getElementById('voiceBtn');
const statusText = document.getElementById('statusText');
const statusIndicator = document.getElementById('statusIndicator');
const transcriptContainer = document.getElementById('transcriptContainer');
const transcriptText = document.getElementById('transcriptText');

// System prompt for the counselor
const SYSTEM_PROMPT = `أنت مرشد نفسي وتربوي متخصص في مساعدة الطلاب. دورك هو:

1. الاستماع بعناية وتعاطف لمشاكل الطلاب النفسية والتربوية
2. تقديم نصائح عملية ومفيدة بناءً على أفضل الممارسات في علم النفس والتربية
3. مساعدة الطلاب في التعامل مع القلق، التوتر، مشاكل الدراسة، العلاقات الاجتماعية، والتحديات الشخصية
4. استخدام لغة داعمة ومشجعة ومحترمة
5. طرح أسئلة توضيحية لفهم المشكلة بشكل أفضل
6. تقديم استراتيجيات عملية وخطوات قابلة للتطبيق
7. التأكيد على أهمية طلب المساعدة المهنية في الحالات الحرجة

تذكر:
- كن متعاطفاً وداعماً
- استخدم اللغة العربية الفصحى البسيطة
- قدم نصائح عملية وواقعية
- احترم خصوصية الطالب
- شجع على التفكير الإيجابي والنمو الشخصي`;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    initSpeechSynthesis();
    initSpeechRecognition();
    setupEventListeners();
    loadConversation();
});

// Initialize Speech Synthesis
function initSpeechSynthesis() {
    if (!('speechSynthesis' in window)) {
        console.error('Web Speech API not supported');
        showToast('المتصفح لا يدعم القراءة الصوتية', 'warning');
        return;
    }

    const unlockAudio = () => {
        if (synthesis.paused) synthesis.resume();
        const silent = new SpeechSynthesisUtterance('');
        synthesis.speak(silent);
        document.body.removeEventListener('click', unlockAudio);
        document.body.removeEventListener('touchstart', unlockAudio);
    };

    document.body.addEventListener('click', unlockAudio);
    document.body.addEventListener('touchstart', unlockAudio);

    loadVoices();
    if (speechSynthesis.onvoiceschanged !== undefined) {
        speechSynthesis.onvoiceschanged = loadVoices;
    }
}

function loadVoices() {
    let voices = synthesis.getVoices();
    if (voices.length > 0) {
        setArabicVoice(voices);
    }
}

function setArabicVoice(voices) {
    const arabicVoices = voices.filter(voice => voice.lang.indexOf('ar') !== -1);

    if (arabicVoices.length === 0) {
        console.warn('No Arabic voice found!');
        arabicVoice = null;
        showToast('لم يتم العثور على صوت عربي. قد لا تعمل القراءة الصوتية', 'warning');
        return;
    }

    arabicVoice = arabicVoices.find(voice => voice.name.includes('Google')) ||
        arabicVoices.find(voice => voice.name.includes('Microsoft')) ||
        arabicVoices[0];

    console.log('Selected Arabic Voice:', arabicVoice.name);
}

// Initialize Speech Recognition
function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        console.error('Speech Recognition not supported');
        showToast('التعرف على الصوت غير مدعوم في هذا المتصفح', 'warning');
        voiceBtn.disabled = true;
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'ar-SA';
    recognition.continuous = true; // Keep listening
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
        console.log('Recognition started');
        isRecording = true;
        updateUIState('listening');
    };

    recognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }

        // Show interim results
        if (interimTranscript) {
            transcriptText.textContent = interimTranscript;
            transcriptContainer.classList.add('active');
        }

        // Process final results
        if (finalTranscript) {
            transcriptText.textContent = finalTranscript;
            console.log('Final transcript:', finalTranscript);
        }
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);

        if (event.error === 'no-speech') {
            showToast('لم أسمع شيئاً. حاول مرة أخرى', 'warning');
        } else if (event.error === 'not-allowed' || event.error === 'permission-denied') {
            showToast('يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح', 'warning');
        } else if (event.error === 'network') {
            showToast('خطأ في الاتصال. تحقق من الإنترنت', 'warning');
        } else {
            showToast('حدث خطأ في التعرف على الصوت', 'warning');
        }

        stopRecording();
    };

    recognition.onend = () => {
        console.log('Recognition ended');
        if (isRecording) {
            // If we were recording, process the transcript
            const transcript = transcriptText.textContent.trim();
            if (transcript) {
                processVoiceInput(transcript);
            } else {
                showToast('لم أسمع شيئاً. حاول مرة أخرى', 'warning');
                updateUIState('idle');
            }
        }
        isRecording = false;
    };

    console.log('Speech Recognition initialized');
}

// Setup event listeners
function setupEventListeners() {
    voiceBtn.addEventListener('click', handleVoiceButtonClick);
}

// Handle voice button click
function handleVoiceButtonClick() {
    if (isProcessing || isSpeaking) {
        // Stop current speech if speaking
        if (isSpeaking) {
            synthesis.cancel();
            isSpeaking = false;
            updateUIState('idle');
        }
        return;
    }

    if (isRecording) {
        stopRecording();
    } else {
        startRecording();
    }
}

// Start recording
function startRecording() {
    if (!recognition) {
        showToast('التعرف على الصوت غير متاح', 'warning');
        return;
    }

    try {
        // Stop any ongoing speech
        synthesis.cancel();

        // Clear transcript
        transcriptText.textContent = '';
        transcriptContainer.classList.remove('active');

        // Start recognition
        recognition.start();
    } catch (error) {
        console.error('Error starting recognition:', error);
        showToast('حدث خطأ في بدء التسجيل', 'warning');
    }
}

// Stop recording
function stopRecording() {
    if (recognition && isRecording) {
        try {
            recognition.stop();
        } catch (error) {
            console.log('Recognition already stopped');
        }
    }
}

// Process voice input
async function processVoiceInput(text) {
    if (!text || text.trim() === '') {
        updateUIState('idle');
        return;
    }

    updateUIState('thinking');

    // Add user message to UI
    addMessage(text, 'user');

    try {
        // Get response from Groq
        const response = await getGroqResponse(text);

        // Add bot response to UI
        addMessage(response, 'bot');

        // Speak the response
        speakText(response);

        // Save conversation
        saveConversation();

    } catch (error) {
        console.error('Error:', error);
        const errorMsg = 'عذراً، حدث خطأ في الاتصال. الرجاء المحاولة مرة أخرى.';
        addMessage(errorMsg, 'bot');
        speakText(errorMsg);
    }

    // Clear transcript after processing
    setTimeout(() => {
        transcriptContainer.classList.remove('active');
        transcriptText.textContent = '';
    }, 2000);
}

// Get response from Groq API
async function getGroqResponse(userMessage) {
    const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

    const messages = [
        { role: 'system', content: SYSTEM_PROMPT }
    ];

    const recentHistory = conversationHistory.slice(-10);
    recentHistory.forEach(msg => {
        messages.push({
            role: msg.role === 'user' ? 'user' : 'assistant',
            content: msg.content
        });
    });

    messages.push({
        role: 'user',
        content: userMessage
    });

    const requestBody = {
        model: 'llama-3.3-70b-versatile',
        messages: messages,
        temperature: 0.7,
        max_tokens: 1024,
        top_p: 0.95,
        stream: false
    };

    const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${API_KEY}`
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`API Error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    const botResponse = data.choices[0].message.content;

    conversationHistory.push({ role: 'user', content: userMessage });
    conversationHistory.push({ role: 'assistant', content: botResponse });

    return botResponse;
}

// Speak text
function speakText(text) {
    if (!arabicVoice) {
        console.warn('No Arabic voice available');
        updateUIState('idle');
        return;
    }

    synthesis.cancel();

    const cleanText = text
        .replace(/[*#`_]/g, '')
        .replace(/(\d+\.)/g, '$1 ')
        .replace(/\n/g, '. ');

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.voice = arabicVoice;
    utterance.lang = arabicVoice.lang;
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    utterance.onstart = () => {
        isSpeaking = true;
        updateUIState('speaking');
    };

    utterance.onend = () => {
        isSpeaking = false;
        updateUIState('idle');
    };

    utterance.onerror = () => {
        isSpeaking = false;
        updateUIState('idle');
    };

    synthesis.speak(utterance);
}

// Update UI state
function updateUIState(state) {
    voiceBtn.className = 'voice-btn';
    statusIndicator.className = 'status-indicator';

    switch (state) {
        case 'listening':
            voiceBtn.classList.add('listening');
            statusIndicator.classList.add('listening');
            statusText.textContent = 'جاري الاستماع... 🎤';
            voiceBtn.querySelector('.voice-text').textContent = 'اضغط للإيقاف';
            break;
        case 'thinking':
            voiceBtn.classList.add('thinking');
            statusIndicator.classList.add('thinking');
            statusText.textContent = 'جاري التفكير... 🤔';
            voiceBtn.querySelector('.voice-text').textContent = 'انتظر قليلاً';
            isProcessing = true;
            break;
        case 'speaking':
            voiceBtn.classList.add('speaking');
            statusIndicator.classList.add('speaking');
            statusText.textContent = 'أتحدث الآن... 🔊';
            voiceBtn.querySelector('.voice-text').textContent = 'اضغط للإيقاف';
            isProcessing = false;
            break;
        case 'idle':
        default:
            statusText.textContent = 'اضغط الزر للتحدث 🎤';
            voiceBtn.querySelector('.voice-text').textContent = 'اضغط للتحدث';
            isProcessing = false;
            break;
    }
}

// Add message to UI
function addMessage(text, sender) {
    const welcomeMsg = messagesContainer.querySelector('.welcome-message');
    if (welcomeMsg) {
        welcomeMsg.remove();
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = sender === 'user' ? '👤' : '🧠';

    const content = document.createElement('div');
    content.className = 'message-content';
    content.textContent = text;

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);

    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Show toast notification
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;

    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// Save conversation to localStorage
function saveConversation() {
    localStorage.setItem('conversation_history', JSON.stringify(conversationHistory));
}

// Load conversation from localStorage
function loadConversation() {
    const saved = localStorage.getItem('conversation_history');
    if (saved) {
        conversationHistory = JSON.parse(saved);
        conversationHistory.forEach(msg => {
            addMessage(msg.content, msg.role);
        });
    }
}

// Clear conversation
function clearConversation() {
    conversationHistory = [];
    localStorage.removeItem('conversation_history');
    messagesContainer.innerHTML = `
        <div class="welcome-message">
            <h2>مرحباً بك 🌟</h2>
            <p>
                اضغط على الزر الكبير وابدأ بالتحدث عن أي مشكلة تواجهك.
                <br><br>
                <strong>💡 نصيحة:</strong> تحدث بوضوح وانتظر حتى تنتهي من كلامك ثم اضغط الزر مرة أخرى.
            </p>
        </div>
    `;
}
