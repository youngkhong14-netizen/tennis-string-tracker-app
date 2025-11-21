import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, addDoc, onSnapshot, collection, query, serverTimestamp } from 'firebase/firestore';

// --- Global Firebase Configuration Variables (Provided by Runtime) ---
// IMPORTANT: These variables are automatically defined in the execution environment.
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

// Helper to format date for display
const formatDate = (timestamp) => {
  if (!timestamp) return 'N/A';
  // Check if timestamp is a Firestore Timestamp object or a standard Date object
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

// Main App Component
const App = () => {
  const [db, setDb] = useState(null);
  const [auth, setAuth] = useState(null);
  const [userId, setUserId] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [stringings, setStringings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState(null);

  // Form State
  const [stringType, setStringType] = useState('');
  const [tension, setTension] = useState('');
  const [racketName, setRacketName] = useState('');


  // 1. Initialize Firebase and Handle Authentication
  useEffect(() => {
    try {
      if (Object.keys(firebaseConfig).length === 0) {
        throw new Error("Firebase configuration not available.");
      }
      const app = initializeApp(firebaseConfig);
      const firestore = getFirestore(app);
      const firebaseAuth = getAuth(app);

      setDb(firestore);
      setAuth(firebaseAuth);

      const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
        if (!user) {
          // Attempt silent sign-in if token is available, otherwise sign in anonymously
          if (initialAuthToken) {
            await signInWithCustomToken(firebaseAuth, initialAuthToken);
          } else {
            await signInAnonymously(firebaseAuth);
          }
        }
        setUserId(firebaseAuth.currentUser?.uid || crypto.randomUUID());
        setIsAuthReady(true);
      });

      return () => unsubscribe(); // Cleanup auth listener
    } catch (e) {
      console.error("Firebase Initialization Error:", e);
      setError("Failed to initialize the application. Check console for details.");
      setIsLoading(false);
    }
  }, []);

  // 2. Fetch/Listen to Stringing Data
  useEffect(() => {
    if (!isAuthReady || !userId || !db) return;

    setIsLoading(true);
    // Path for private user data: /artifacts/{appId}/users/{userId}/stringing_records
    const collectionPath = `artifacts/${appId}/users/${userId}/stringing_records`;
    const stringingRef = collection(db, collectionPath);
    const q = query(stringingRef);

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const records = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        // Ensure date is handled correctly for display, falling back to a dummy string if missing
        date: doc.data().date || serverTimestamp(),
      })).sort((a, b) => b.date.toDate().getTime() - a.date.toDate().getTime()); // Sort newest first

      setStringings(records);
      setIsLoading(false);
      setError(null);
    }, (e) => {
      console.error("Firestore Snapshot Error:", e);
      setError("Failed to load stringing records.");
      setIsLoading(false);
    });

    return () => unsubscribe(); // Cleanup snapshot listener
  }, [isAuthReady, userId, db]);


  // 3. Handle Form Submission
  const handleAddStringing = async () => {
    if (!db || !userId) {
      setError("Application not fully initialized. Please wait.");
      return;
    }
    if (!stringType || !tension || !racketName) {
      setError("Please fill in Racket Name, String Type, and Tension.");
      return;
    }

    try {
      const collectionPath = `artifacts/${appId}/users/${userId}/stringing_records`;
      await addDoc(collection(db, collectionPath), {
        racketName: racketName.trim(),
        stringType: stringType.trim(),
        tension: tension.trim(),
        date: serverTimestamp(),
      });

      // Reset form and close modal
      setStringType('');
      setTension('');
      setRacketName('');
      setIsAdding(false);
      setError(null);

    } catch (e) {
      console.error("Error adding document: ", e);
      setError("Failed to save new stringing record. See console for error.");
    }
  };

  // UI Components
  const Header = () => (
    <div className="bg-indigo-600 p-6 shadow-lg rounded-b-xl mb-4">
      <h1 className="text-3xl font-extrabold text-white text-center tracking-tight">
        Racket String Tracker
      </h1>
      <div className="mt-2 text-center text-sm font-medium text-indigo-200">
        User ID: {userId ? userId : 'Loading...'}
      </div>
      <div className="mt-4 flex justify-between items-center">
        <div className="text-white">
          <span className="text-5xl font-bold">{stringings.length}</span>
          <span className="text-indigo-200 text-sm ml-1 block -mt-1">
            Total String Jobs
          </span>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="bg-green-400 hover:bg-green-500 text-indigo-900 font-bold py-3 px-6 rounded-full shadow-lg transition duration-150 transform hover:scale-105 flex items-center"
          aria-label="Add new stringing record"
        >
          <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path></svg>
          New Stringing
        </button>
      </div>
    </div>
  );

  const StringingList = () => {
    if (isLoading) {
      return (
        <div className="text-center p-8 text-gray-500">
          <svg className="animate-spin h-8 w-8 mx-auto text-indigo-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-3">Loading records...</p>
        </div>
      );
    }

    if (stringings.length === 0) {
      return (
        <div className="text-center p-12 text-gray-500">
          <p className="text-xl mb-3">🪢</p>
          <p>No stringing records yet! Tap "New Stringing" to add your first job.</p>
        </div>
      );
    }

    // Grouping by racket name
    const groupedStringings = stringings.reduce((acc, record) => {
      const name = record.racketName || 'Unknown Racket';
      if (!acc[name]) {
        acc[name] = [];
      }
      acc[name].push(record);
      return acc;
    }, {});


    return (
      <div className="space-y-6 p-4 md:p-6 pb-20">
        {Object.entries(groupedStringings).map(([racketName, records]) => (
          <RacketCard key={racketName} racketName={racketName} records={records} />
        ))}
      </div>
    );
  };

  const RacketCard = ({ racketName, records }) => {
      const latestRecord = records[0];

      return (
        <div className="bg-white p-4 rounded-xl shadow-lg border-t-4 border-indigo-500 transition duration-300 hover:shadow-2xl">
          <h2 className="text-xl font-bold text-indigo-700 mb-2 flex items-center">
            <svg className="w-5 h-5 mr-2 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            {racketName}
            <span className="ml-auto text-sm font-medium text-gray-500 bg-indigo-100 px-3 py-1 rounded-full">
              {records.length} Jobs
            </span>
          </h2>

          <div className="border-t border-gray-100 my-3"></div>

          <p className="text-sm font-semibold text-gray-600 mb-1">Latest Stringing Details:</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="col-span-1">
              <span className="font-medium text-indigo-500">Date:</span> {formatDate(latestRecord.date)}
            </div>
            <div className="col-span-1">
              <span className="font-medium text-indigo-500">Tension:</span> {latestRecord.tension}
            </div>
            <div className="col-span-2">
              <span className="font-medium text-indigo-500">String:</span> {latestRecord.stringType}
            </div>
          </div>
        </div>
      );
  };

  const AddModal = () => (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white w-full max-w-md rounded-xl shadow-2xl p-6 transform transition-all duration-300 scale-100">
        <h2 className="text-2xl font-bold text-indigo-700 mb-4 border-b pb-2">Add New Stringing</h2>
        {error && <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 text-sm">{error}</div>}

        <div className="space-y-4">
          <Input label="Racket Name (e.g., Blade 98)" value={racketName} onChange={setRacketName} placeholder="Enter the racket model" />
          <Input label="String Type (e.g., Luxilon ALU Power)" value={stringType} onChange={setStringType} placeholder="Enter string brand and model" />
          <Input label="Tension (e.g., 52/50 lbs)" value={tension} onChange={setTension} placeholder="Enter tension (e.g. 55 lbs)" />
        </div>

        <div className="mt-6 flex justify-end space-x-3">
          <button
            onClick={() => { setIsAdding(false); setError(null); }}
            className="px-4 py-2 text-gray-600 bg-gray-200 rounded-full hover:bg-gray-300 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleAddStringing}
            className="px-6 py-2 bg-indigo-600 text-white font-semibold rounded-full hover:bg-indigo-700 transition shadow-lg"
          >
            Save Record
          </button>
        </div>
      </div>
    </div>
  );

  const Input = ({ label, value, onChange, placeholder }) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 transition duration-150"
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 font-inter antialiased">
      <div className="mx-auto max-w-md shadow-2xl bg-white min-h-screen">
        <Header />
        <StringingList />
        {isAdding && <AddModal />}
      </div>
    </div>
  );
};

export default App;