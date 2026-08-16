import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPublicAppointmentApi } from '../services/api';
import { 
  HeartPulse, 
  Stethoscope, 
  Calendar, 
  Clock, 
  Phone, 
  MapPin, 
  CheckCircle2, 
  Activity, 
  ShieldCheck, 
  ArrowRight, 
  Sparkles, 
  TestTube, 
  Radio, 
  Pill, 
  Building2, 
  Users, 
  Award, 
  UserCheck, 
  Printer, 
  X, 
  ChevronRight, 
  Star, 
  Heart, 
  Microscope,
  Baby,
  Bone,
  Search,
  Lock,
  Mail,
  Send,
  Zap,
  BadgeCheck,
  HelpCircle,
  ChevronDown,
  Plus,
  ArrowUpRight,
  Syringe,
  Timer,
  FileText,
  Ambulance,
  Compass,
  Check
} from 'lucide-react';

interface SpecialistDoctor {
  id: string;
  name: string;
  role: string;
  department: string;
  departmentCategory: 'general' | 'pediatric' | 'radiology' | 'maternity' | 'surgery' | 'pharmacy';
  experience: string;
  qualifications: string;
  avatarInitials: string;
  avatarBg: string;
  rating: number;
  reviewsCount: number;
  consultationFee: string;
  availableDays: string;
  nextSlot: string;
  specialties: string[];
}

const SPECIALIST_DOCTORS: SpecialistDoctor[] = [
  {
    id: 'doc-1',
    name: 'Dr. Samuel Miller, MD',
    role: 'Chief Medical Officer & Consultant Physician',
    department: 'General & Internal Medicine',
    departmentCategory: 'general',
    experience: '15+ Years Clinical Experience',
    qualifications: 'MD, FACP (Internal Medicine & Diabetology)',
    avatarInitials: 'SM',
    avatarBg: 'bg-emerald-900 text-emerald-100',
    rating: 4.9,
    reviewsCount: 148,
    consultationFee: '500 ETB',
    availableDays: 'Monday – Friday • 08:30 AM – 04:00 PM',
    nextSlot: 'Today, 02:00 PM',
    specialties: ['Hypertension', 'Diabetes Management', 'Preventative Care', 'Complex Adult Pathology']
  },
  {
    id: 'doc-2',
    name: 'Dr. Elizabeth Hayes, MD',
    role: 'Head of Pediatric & Adolescent Medicine',
    department: 'Pediatrics & Child Health',
    departmentCategory: 'pediatric',
    experience: '12+ Years Clinical Experience',
    qualifications: 'MD, FAAP (Pediatric Critical Care & Neonatology)',
    avatarInitials: 'EH',
    avatarBg: 'bg-sky-900 text-sky-100',
    rating: 5.0,
    reviewsCount: 182,
    consultationFee: '500 ETB',
    availableDays: 'Monday – Saturday • 09:00 AM – 03:30 PM',
    nextSlot: 'Today, 03:30 PM',
    specialties: ['Childhood Immunizations', 'Infant Growth & Nutrition', 'Pediatric Pulmonology', 'Newborn Care']
  },
  {
    id: 'doc-3',
    name: 'Dr. Marcus Thorne, MD',
    role: 'Lead Diagnostic & Interventional Radiologist',
    department: 'Radiology & Imaging Center',
    departmentCategory: 'radiology',
    experience: '14+ Years Clinical Experience',
    qualifications: 'MD, FRCR (Cross-Sectional Imaging & Ultrasound)',
    avatarInitials: 'MT',
    avatarBg: 'bg-indigo-900 text-indigo-100',
    rating: 4.9,
    reviewsCount: 96,
    consultationFee: '600 ETB',
    availableDays: 'Monday – Friday • 08:00 AM – 05:00 PM',
    nextSlot: 'Tomorrow, 09:00 AM',
    specialties: ['Digital X-Ray Reporting', 'Color Doppler Ultrasound', 'CT Scan Analysis', 'MRI Interpretation']
  },
  {
    id: 'doc-4',
    name: 'Dr. Hanna Tadesse, MD',
    role: 'Senior Consultant Obstetrician & Gynecologist',
    department: 'Obstetrics & Maternal Care',
    departmentCategory: 'maternity',
    experience: '11+ Years Clinical Experience',
    qualifications: 'MD, FACOG (Maternal-Fetal Medicine)',
    avatarInitials: 'HT',
    avatarBg: 'bg-rose-900 text-rose-100',
    rating: 4.8,
    reviewsCount: 135,
    consultationFee: '550 ETB',
    availableDays: 'Tuesday – Saturday • 09:30 AM – 04:30 PM',
    nextSlot: 'Tomorrow, 10:30 AM',
    specialties: ['High-Risk Antenatal Care', 'Obstetric Ultrasound', 'Laparoscopic Surgery', 'Postnatal Wellness']
  },
  {
    id: 'doc-5',
    name: 'Dr. Abel Bekele, MD',
    role: 'Senior Consultant Orthopedic Surgeon',
    department: 'Orthopedics & Trauma Center',
    departmentCategory: 'surgery',
    experience: '16+ Years Clinical Experience',
    qualifications: 'MD, FACS (Orthopedic Trauma & Joint Surgery)',
    avatarInitials: 'AB',
    avatarBg: 'bg-amber-900 text-amber-100',
    rating: 4.9,
    reviewsCount: 114,
    consultationFee: '650 ETB',
    availableDays: 'Mon, Wed, Fri • 08:30 AM – 02:00 PM',
    nextSlot: 'Wednesday, 08:30 AM',
    specialties: ['Fracture Reconstruction', 'Arthroscopic Surgery', 'Spinal Alignment', 'Sports Medicine']
  },
  {
    id: 'doc-6',
    name: 'Dr. Sophia Lin, PharmD',
    role: 'Director of Clinical Pharmacology & Dispensary',
    department: 'Clinical Pharmacy Services',
    departmentCategory: 'pharmacy',
    experience: '10+ Years Clinical Experience',
    qualifications: 'PharmD, BCPS (Hospital Therapeutics)',
    avatarInitials: 'SL',
    avatarBg: 'bg-teal-900 text-teal-100',
    rating: 4.9,
    reviewsCount: 88,
    consultationFee: '300 ETB',
    availableDays: 'Monday – Saturday • 08:00 AM – 06:00 PM',
    nextSlot: 'Today, 11:30 AM',
    specialties: ['Medication Therapy Management', 'Drug Interaction Screening', 'Chronic Care Counseling']
  }
];

const CLINICAL_SERVICES = [
  {
    id: 'srv-1',
    category: 'general',
    icon: Stethoscope,
    title: 'General & Internal Medicine',
    description: 'Comprehensive adult health management, routine screenings, preventative care, and specialized treatment of chronic conditions.',
    tags: ['EHR-Connected', 'Prescription Workstation', 'Specialist Clinics'],
    waitEstimate: '~10 mins',
    badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    accentColor: 'text-emerald-700'
  },
  {
    id: 'srv-2',
    category: 'pediatric',
    icon: Baby,
    title: 'Pediatrics & Child Health',
    description: 'Specialized compassionate healthcare for newborns, infants, and adolescents, including immunizations and developmental pediatric checkups.',
    tags: ['Vaccination Desk', 'Neonatal Care', 'Child Growth Charts'],
    waitEstimate: '~5 mins',
    badgeColor: 'bg-sky-50 text-sky-800 border-sky-200',
    accentColor: 'text-sky-700'
  },
  {
    id: 'srv-3',
    category: 'diagnostics',
    icon: TestTube,
    title: 'Advanced Pathology Laboratory',
    description: 'High-throughput automated diagnostic lab offering 30+ validated assays across hematology, biochemistry, infectious disease, and lipid panels.',
    tags: ['15-Min Turnaround', 'Abnormal Flags', 'Sterile Assays'],
    waitEstimate: 'Rapid ~15 mins',
    badgeColor: 'bg-purple-50 text-purple-800 border-purple-200',
    accentColor: 'text-purple-700'
  },
  {
    id: 'srv-4',
    category: 'diagnostics',
    icon: Radio,
    title: 'Digital Radiology & Imaging (DICOM)',
    description: 'State-of-the-art imaging center equipped with high-resolution digital X-Ray, color Doppler Ultrasound, CT scan, and high-contrast DICOM readers.',
    tags: ['High-Res Scan Frame', 'Zero Delay Reporting', 'Radiation-Safe'],
    waitEstimate: 'Same-Day Reporting',
    badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    accentColor: 'text-indigo-700'
  },
  {
    id: 'srv-5',
    category: 'surgery',
    icon: Bone,
    title: 'Orthopedic & Trauma Surgery',
    description: 'Comprehensive musculoskeletal care, fracture clinic, joint replacement consultations, athletic injury recovery, and spinal therapies.',
    tags: ['Fracture Clinic', 'Sports Rehab', 'Joint Care'],
    waitEstimate: 'By Appointment',
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    accentColor: 'text-amber-700'
  },
  {
    id: 'srv-6',
    category: 'general',
    icon: Heart,
    title: 'Cardiology & Vascular Wellness',
    description: 'Advanced electrocardiography (ECG), blood pressure profiling, cardiac stress evaluations, and individualized vascular prevention regimens.',
    tags: ['Digital ECG', 'Hypertension Clinic', 'Cardiac Risk Profile'],
    waitEstimate: '~15 mins',
    badgeColor: 'bg-rose-50 text-rose-800 border-rose-200',
    accentColor: 'text-rose-700'
  },
  {
    id: 'srv-7',
    category: 'pharmacy',
    icon: Pill,
    title: '24/7 Central Pharmacy & Dispensary',
    description: 'Fully stocked hospital dispensary with computerized stock management, real-time dosage verification, and clinical pharmacist counseling.',
    tags: ['Auto Batch Check', 'Digital Dosages', 'Direct Dispensing'],
    waitEstimate: 'Instant < 5 mins',
    badgeColor: 'bg-teal-50 text-teal-800 border-teal-200',
    accentColor: 'text-teal-700'
  },
  {
    id: 'srv-8',
    category: 'emergency',
    icon: Building2,
    title: 'Inpatient Ward Suites & ICU',
    description: 'Modern private and semi-private ward rooms with round-the-clock nursing supervision, advanced telemetry monitoring, and comfort amenities.',
    tags: ['24/7 Nurse Station', 'Telemetry Monitor', 'Sterile Surgical Suites'],
    waitEstimate: '24/7 Staffed',
    badgeColor: 'bg-slate-100 text-deep-navy border-slate-300',
    accentColor: 'text-deep-navy'
  }
];

const FAQS = [
  {
    q: 'How does the online appointment booking work?',
    a: 'When you select a doctor and time slot on this website, your booking is transmitted directly into the hospital’s Central Reception & Appointments worklist in real-time. You receive an official voucher with an Appointment ID to present upon arrival.'
  },
  {
    q: 'Do I need to pay online in advance?',
    a: 'No advance online payment is required. You can book your appointment completely free online. Fee settlement (Cash, Telebirr, CBE Bank Transfer, or Insurance) takes place at the Central Reception Desk when you check in.'
  },
  {
    q: 'How quickly are laboratory test and X-Ray results ready?',
    a: 'Our automated pathology analyzers and digital DICOM radiology systems deliver routine test results and X-Ray images directly to your doctor’s screen within 15 to 30 minutes, eliminating unnecessary repeat visits.'
  },
  {
    q: 'Is emergency medical care available around the clock?',
    a: 'Yes, MediCare General Hospital operates a fully equipped 24/7 Trauma, Emergency, and Intensive Care Unit (ICU) with resident emergency physicians and direct ambulance dispatch.'
  }
];

const SYMPTOM_PRESETS = [
  { label: 'Fever & Persistent Headache', dept: 'General & Internal Medicine', doc: 'Dr. Samuel Miller, MD' },
  { label: 'Infant Cough / Vaccination', dept: 'Pediatrics & Child Health', doc: 'Dr. Elizabeth Hayes, MD' },
  { label: 'Prenatal Ultrasound & Checkup', dept: 'Obstetrics & Maternal Care', doc: 'Dr. Hanna Tadesse, MD' },
  { label: 'Joint Pain / Fracture Review', dept: 'Orthopedics & Trauma Center', doc: 'Dr. Abel Bekele, MD' },
  { label: 'X-Ray / Ultrasound Scan', dept: 'Radiology & Imaging Center', doc: 'Dr. Marcus Thorne, MD' }
];

export const PortfolioPage: React.FC = () => {
  const navigate = useNavigate();

  // Active Category Filter for Services
  const [serviceFilter, setServiceFilter] = useState<'all' | 'general' | 'pediatric' | 'diagnostics' | 'surgery' | 'pharmacy'>('all');
  
  // Search state for doctors
  const [doctorSearch, setDoctorSearch] = useState('');
  
  // FAQ accordion state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Booking Modal State
  const [showBookModal, setShowBookModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedAppointment, setConfirmedAppointment] = useState<any | null>(null);
  const [showConfirmationSlip, setShowConfirmationSlip] = useState(false);

  // Booking Form Fields
  const [bookForm, setBookForm] = useState({
    patientName: '',
    patientPhone: '',
    patientEmail: '',
    gender: 'Female',
    age: '28',
    department: 'General & Internal Medicine',
    doctorName: 'Dr. Samuel Miller, MD',
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    timeSlot: '10:00 AM',
    reason: 'Routine health checkup and physical evaluation'
  });

  const filteredServices = useMemo(() => {
    if (serviceFilter === 'all') return CLINICAL_SERVICES;
    return CLINICAL_SERVICES.filter(s => s.category === serviceFilter);
  }, [serviceFilter]);

  const filteredDoctors = useMemo(() => {
    if (!doctorSearch.trim()) return SPECIALIST_DOCTORS;
    const q = doctorSearch.toLowerCase();
    return SPECIALIST_DOCTORS.filter(d => 
      d.name.toLowerCase().includes(q) || 
      d.department.toLowerCase().includes(q) ||
      d.specialties.some(s => s.toLowerCase().includes(q))
    );
  }, [doctorSearch]);

  const handleOpenBooking = (dept?: string, doctor?: string, reason?: string) => {
    setBookForm(prev => ({
      ...prev,
      department: dept || prev.department,
      doctorName: doctor || prev.doctorName,
      reason: reason || prev.reason
    }));
    setShowBookModal(true);
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.patientName || !bookForm.patientPhone) {
      alert('Please enter patient name and contact phone number.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await createPublicAppointmentApi(bookForm);
      setConfirmedAppointment(res.data);
      setShowBookModal(false);
      setShowConfirmationSlip(true);
    } catch (err: any) {
      console.error('Book appointment error:', err);
      alert(err.response?.data?.message || 'Failed to book appointment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-deep-navy font-sans selection:bg-emerald-500 selection:text-white">
      {/* ========================================================================= */}
      {/* 1. TOP EMERGENCY & RAPID ACCESS STATUS BAR                                */}
      {/* ========================================================================= */}
      <div className="bg-slate-900 text-slate-200 text-xs px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between border-b border-slate-800 relative z-50">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 bg-rose-500/20 text-rose-300 font-bold px-2.5 py-0.5 rounded-full border border-rose-500/30 text-[11px] uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            24/7 Trauma Emergency
          </span>
          <span className="text-slate-400 hidden sm:inline">Direct Ambulance Dispatch:</span>
          <a href="tel:911" className="font-extrabold text-emerald-400 hover:text-emerald-300 flex items-center gap-1">
            <Phone className="w-3.5 h-3.5" /> +251 11 550 0000 / 911
          </a>
        </div>

        <div className="flex items-center gap-4 text-[11px]">
          <span className="hidden md:flex items-center gap-1 text-slate-400">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Bole Medhanialem Avenue, Addis Ababa
          </span>
          <div className="h-3 w-px bg-slate-700 hidden md:block" />
          <button
            onClick={() => navigate('/login')}
            className="text-emerald-400 hover:text-white font-bold transition-colors flex items-center gap-1 bg-slate-800 px-2.5 py-1 rounded-md border border-slate-700"
          >
            <Lock className="w-3 h-3" /> Staff Workstation Login
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. MAIN HEADER NAVIGATION BAR                                            */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-sm px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Hospital Logo & Brand Mark */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-slate-900 to-slate-800 text-emerald-400 flex items-center justify-center font-black text-xl shadow-lg border border-slate-700">
              <HeartPulse className="w-6 h-6 text-emerald-400 animate-heartbeat" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xl font-black text-slate-900 tracking-tight">MediCare</span>
                <span className="bg-emerald-100 text-emerald-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-300">
                  HOSPITAL
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-semibold">Tertiary Healthcare & Specialist Clinics</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="hidden lg:flex items-center space-x-7 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <a href="#services" className="hover:text-emerald-700 transition-colors">Clinical Specialties</a>
            <a href="#doctors" className="hover:text-emerald-700 transition-colors">Specialist Physicians</a>
            <a href="#pathway" className="hover:text-emerald-700 transition-colors">Care Journey</a>
            <a href="#facilities" className="hover:text-emerald-700 transition-colors">Hospital Facilities</a>
            <a href="#faq" className="hover:text-emerald-700 transition-colors">Patient FAQs</a>
            <a href="#contact" className="hover:text-emerald-700 transition-colors">Contact & Hours</a>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => handleOpenBooking()}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 animate-shimmer hover:scale-[1.02]"
            >
              <Calendar className="w-4 h-4" />
              <span>Book Appointment</span>
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 3. HERO SECTION WITH SEARCH & INTERACTIVE SYMPTOM PRESETS               */}
      {/* ========================================================================= */}
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/60 via-slate-50 to-white pt-12 pb-20 px-6">
        {/* Soft Background Accent Glows */}
        <div className="absolute top-10 left-10 w-96 h-96 bg-emerald-300/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-20 right-10 w-96 h-96 bg-sky-300/20 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto relative z-10 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Hero Content */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900 text-emerald-400 text-xs font-bold shadow-sm">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Next-Generation Healthcare • Addis Ababa, Ethiopia</span>
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-6xl font-black text-slate-900 leading-[1.1] tracking-tight">
                Compassionate Care, <br />
                <span className="text-emerald-700">World-Class Medical Precision.</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl font-normal">
                Welcome to MediCare General Hospital. Experience zero-delay outpatient triage, high-definition digital radiology, 15-minute laboratory diagnostics, and dedicated specialist physicians who put your family first.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => handleOpenBooking()}
                  className="px-7 py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center gap-2 animate-shimmer"
                >
                  <Calendar className="w-5 h-5" />
                  <span>Book Consultation Online</span>
                </button>

                <a
                  href="#services"
                  className="px-6 py-3.5 bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm rounded-xl border border-slate-200 transition-all flex items-center gap-2 shadow-sm"
                >
                  <span>Explore Medical Services</span>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                </a>
              </div>

              {/* Trust Badges */}
              <div className="flex flex-wrap items-center gap-6 pt-4 text-xs text-slate-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> 100% Free Online Scheduling
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Direct Sync to Reception Desk
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Instant Digital Voucher
                </span>
              </div>
            </div>

            {/* Right Hero Interactive Card */}
            <div className="lg:col-span-5">
              <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200/90 space-y-6 relative overflow-hidden">
                <div className="flex justify-between items-center border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">Fast Track Portal</span>
                    <h3 className="text-lg font-black text-slate-900">Book in 30 Seconds</h3>
                  </div>
                  <div className="p-2.5 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200">
                    <Zap className="w-5 h-5" />
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Quick Consultation by Concern:
                  </span>
                  <div className="flex flex-col gap-2">
                    {SYMPTOM_PRESETS.map((item, i) => (
                      <button
                        key={i}
                        onClick={() => handleOpenBooking(item.dept, item.doc, item.label)}
                        className="p-2.5 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200 rounded-xl text-left text-xs transition-all flex items-center justify-between group"
                      >
                        <div>
                          <strong className="text-slate-800 group-hover:text-emerald-900 block font-bold">{item.label}</strong>
                          <span className="text-[11px] text-slate-500">{item.dept}</span>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 transition-transform group-hover:translate-x-1" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 bg-slate-900 text-white rounded-2xl flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-400" />
                    <span>Average Wait Today:</span>
                  </div>
                  <strong className="text-emerald-400 font-extrabold">&lt; 8 minutes</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Metric Stats Banner */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-6 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="p-3">
              <strong className="text-3xl sm:text-4xl font-black text-slate-900 block">50+</strong>
              <span className="text-xs font-bold text-slate-600 block mt-1">Board-Certified Specialists</span>
              <p className="text-[11px] text-slate-400">Fellowship-trained across all major disciplines</p>
            </div>
            <div className="p-3 border-l border-slate-100">
              <strong className="text-3xl sm:text-4xl font-black text-emerald-700 block">24/7</strong>
              <span className="text-xs font-bold text-slate-600 block mt-1">Trauma, ICU & Surgery</span>
              <p className="text-[11px] text-slate-400">Round-the-clock emergency surgical readiness</p>
            </div>
            <div className="p-3 border-l border-slate-100">
              <strong className="text-3xl sm:text-4xl font-black text-slate-900 block">100k+</strong>
              <span className="text-xs font-bold text-slate-600 block mt-1">Patient Visits Treated</span>
              <p className="text-[11px] text-slate-400">Trusted by families in Addis Ababa and beyond</p>
            </div>
            <div className="p-3 border-l border-slate-100">
              <strong className="text-3xl sm:text-4xl font-black text-emerald-700 block">99.8%</strong>
              <span className="text-xs font-bold text-slate-600 block mt-1">Patient Satisfaction</span>
              <p className="text-[11px] text-slate-400">Exemplary clinical care rating & hygiene</p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 4. CLINICAL SPECIALTIES & SERVICES GRID                                   */}
      {/* ========================================================================= */}
      <section id="services" className="py-20 px-6 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-100 pb-6">
            <div className="space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-200">
                Specialized Departments
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Our Core Medical & Diagnostic Specialties
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-2xl">
                Every department is fully integrated with our electronic health record system, automated laboratory analyzers, and on-site pharmacy dispensary.
              </p>
            </div>

            {/* Department Category Filter Pills */}
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200 text-xs font-bold">
              {[
                { id: 'all', label: 'All Services' },
                { id: 'general', label: 'Medicine & Cardiology' },
                { id: 'pediatric', label: 'Pediatrics' },
                { id: 'diagnostics', label: 'Lab & Radiology' },
                { id: 'surgery', label: 'Surgery & Ortho' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setServiceFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-xl transition-all ${
                    serviceFilter === tab.id
                      ? 'bg-slate-900 text-emerald-400 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredServices.map(srv => (
              <div
                key={srv.id}
                className="bg-slate-50 hover:bg-white rounded-3xl p-6 border border-slate-200 hover:border-slate-300 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between space-y-4 group"
              >
                <div className="space-y-3">
                  <div className="flex justify-between items-start">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-sm ${srv.badgeColor}`}>
                      <srv.icon className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                      {srv.waitEstimate}
                    </span>
                  </div>

                  <h3 className="font-extrabold text-base text-slate-900 group-hover:text-emerald-800 transition-colors">
                    {srv.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed font-normal">
                    {srv.description}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200/80">
                  <div className="flex flex-wrap gap-1">
                    {srv.tags.map((t, i) => (
                      <span key={i} className="text-[10px] font-semibold bg-white text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                        {t}
                      </span>
                    ))}
                  </div>

                  <button
                    onClick={() => handleOpenBooking(srv.title)}
                    className="w-full py-2.5 bg-white group-hover:bg-emerald-700 text-slate-800 group-hover:text-white text-xs font-bold rounded-xl border border-slate-200 group-hover:border-emerald-700 transition-all flex items-center justify-center gap-1 shadow-sm"
                  >
                    <span>Schedule Consultation</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 5. MEDICAL SPECIALISTS DIRECTORY & DOCTORS ROSTER                        */}
      {/* ========================================================================= */}
      <section id="doctors" className="py-20 px-6 bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-200">
                Medical Faculty
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                Our Senior Physicians & Surgeons
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-2xl">
                Consult with verified healthcare leaders who prioritize accurate diagnosis, clear patient communication, and comprehensive treatment plans.
              </p>
            </div>

            {/* Doctor Search Bar */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Search by doctor name or specialty..."
                value={doctorSearch}
                onChange={e => setDoctorSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDoctors.map(doc => (
              <div
                key={doc.id}
                className="bg-white rounded-3xl p-6 border border-slate-200 hover:border-slate-300 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-4">
                  {/* Top Header Card Info */}
                  <div className="flex items-start gap-3.5">
                    <div className={`w-14 h-14 rounded-2xl ${doc.avatarBg} font-black text-lg flex items-center justify-center shadow-md shrink-0`}>
                      {doc.avatarInitials}
                    </div>
                    <div className="overflow-hidden">
                      <h3 className="font-extrabold text-base text-slate-900 truncate">{doc.name}</h3>
                      <p className="text-xs text-emerald-700 font-bold">{doc.department}</p>
                      <span className="text-[11px] text-slate-400 block truncate">{doc.qualifications}</span>
                    </div>
                  </div>

                  {/* Rating & Fee Pill Bar */}
                  <div className="p-3 bg-slate-50 rounded-2xl space-y-2 border border-slate-100 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Patient Rating:</span>
                      <span className="text-amber-600 font-bold flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{doc.rating}</span>
                        <span className="text-[10px] text-slate-400">({doc.reviewsCount} reviews)</span>
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Consultation Fee:</span>
                      <strong className="font-bold text-slate-900">{doc.consultationFee}</strong>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/60">
                      <span className="text-slate-500">Next Available Slot:</span>
                      <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded text-[10px]">
                        {doc.nextSlot}
                      </span>
                    </div>
                  </div>

                  {/* Specialties Pills */}
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1.5">
                      Clinical Focus Areas:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {doc.specialties.map((sp, idx) => (
                        <span key={idx} className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-medium">
                          {sp}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleOpenBooking(doc.department, doc.name)}
                  className="w-full py-3 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Book with {doc.name.split(',')[0]}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 6. PATIENT CARE JOURNEY & CLINICAL PATHWAY                                */}
      {/* ========================================================================= */}
      <section id="pathway" className="py-20 px-6 bg-slate-900 text-white relative overflow-hidden">
        <div className="max-w-7xl mx-auto relative z-10 space-y-14">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
              Zero-Delay Care Model
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              How Your Patient Journey Works at MediCare
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-normal">
              Designed from the ground up to eliminate waiting, reduce paperwork, and provide instant medical transparency.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 relative">
            {[
              {
                step: '01',
                title: 'Online Booking',
                desc: 'Select your doctor & time slot for free. Instant reception queue transmission.'
              },
              {
                step: '02',
                title: 'Rapid Triage',
                desc: 'Nurse records vital signs, BMI, and ABO blood group in under 3 minutes.'
              },
              {
                step: '03',
                title: 'Doctor Clinic',
                desc: 'In-depth consultation, clinical history review, and specialized diagnostic orders.'
              },
              {
                step: '04',
                title: 'Instant Lab & Scans',
                desc: 'Pathology results & DICOM imaging returned to doctor in 15 to 30 minutes.'
              },
              {
                step: '05',
                title: 'Pharmacy & Pay',
                desc: 'Electronic prescription dispensed instantly with Telebirr or CBE cashier payment.'
              }
            ].map((p, idx) => (
              <div key={idx} className="p-5 bg-white/5 rounded-2xl border border-white/10 space-y-2 hover:bg-white/10 transition-all">
                <span className="text-2xl font-black text-emerald-400 block font-mono">{p.step}</span>
                <h3 className="text-sm font-bold text-white">{p.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed font-light">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 7. FREQUENTLY ASKED QUESTIONS (FAQ) ACCORDION                            */}
      {/* ========================================================================= */}
      <section id="faq" className="py-20 px-6 bg-white border-t border-slate-200">
        <div className="max-w-4xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-200">
              Clear & Transparent
            </span>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Everything you need to know about our services, appointments, and billing.
            </p>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden transition-all"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-5 text-left font-bold text-sm text-slate-900 flex justify-between items-center gap-4 hover:text-emerald-800 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-700' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-xs text-slate-600 leading-relaxed border-t border-slate-200/60 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 8. FOOTER WITH COMPLETE TOBYA & DAGIM BEKELE ATTRIBUTION                 */}
      {/* ========================================================================= */}
      <footer id="contact" className="bg-slate-950 text-white pt-16 pb-12 px-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-12 border-b border-slate-800/80">
            {/* Hospital Brand & Intro */}
            <div className="space-y-4">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center font-bold shadow-md">
                  <HeartPulse className="w-6 h-6" />
                </div>
                <span className="text-xl font-black text-white">MediCare Hospital</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Premier general hospital and healthcare systems providing compassionate, multidisciplinary medical excellence in Addis Ababa.
              </p>
            </div>

            {/* Department Links */}
            <div className="space-y-3 text-xs text-slate-300">
              <h4 className="font-extrabold text-white uppercase tracking-wider text-xs">Medical Centers</h4>
              <ul className="space-y-2">
                <li><a href="#services" className="hover:text-emerald-400">Internal Medicine & Diabetology</a></li>
                <li><a href="#services" className="hover:text-emerald-400">Pediatric & Child Health Clinic</a></li>
                <li><a href="#services" className="hover:text-emerald-400">Automated Pathology Laboratory</a></li>
                <li><a href="#services" className="hover:text-emerald-400">Digital Radiology Suite (DICOM)</a></li>
                <li><a href="#services" className="hover:text-emerald-400">24/7 Central Hospital Pharmacy</a></li>
              </ul>
            </div>

            {/* Operating Hours */}
            <div className="space-y-3 text-xs text-slate-300">
              <h4 className="font-extrabold text-white uppercase tracking-wider text-xs">Working Hours</h4>
              <div className="space-y-1.5 text-[11px]">
                <p className="flex justify-between border-b border-slate-800 pb-1">
                  <span>Emergency & ICU:</span>
                  <strong className="text-emerald-400">24/7 Open</strong>
                </p>
                <p className="flex justify-between border-b border-slate-800 pb-1">
                  <span>Outpatient Clinics:</span>
                  <span>Mon–Sat: 08:00 AM – 08:00 PM</span>
                </p>
                <p className="flex justify-between border-b border-slate-800 pb-1">
                  <span>Pathology Lab:</span>
                  <span>Mon–Sat: 07:00 AM – 09:00 PM</span>
                </p>
                <p className="flex justify-between">
                  <span>Sunday Clinic:</span>
                  <span>09:00 AM – 04:00 PM</span>
                </p>
              </div>
            </div>

            {/* Location & Emergency Contact */}
            <div className="space-y-3 text-xs text-slate-300">
              <h4 className="font-extrabold text-white uppercase tracking-wider text-xs">Direct Contact</h4>
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>Bole Medhanialem Avenue, Healthcare City, Addis Ababa, Ethiopia</span>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-bold text-white">+251 11 550 0000 / +251 911 234 567</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>contact@medcare.com</span>
              </p>
            </div>
          </div>

          {/* Bottom Attribution Bar */}
          <div className="flex flex-col md:flex-row items-center justify-between text-xs text-slate-400 gap-4 pt-4 border-t border-slate-800/80">
            <div className="flex flex-col sm:flex-row items-center gap-2 text-center sm:text-left">
              <p>© 2026 MediCare General Hospital & Health Systems. All rights reserved.</p>
              <span className="hidden sm:inline">•</span>
              <p className="text-slate-300">
                Developed by <strong className="text-white font-bold">Tobya</strong> | Lead Developer:{' '}
                <a
                  href="https://dagimbekelebunera.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 hover:underline font-bold transition-all inline-flex items-center gap-1"
                >
                  <span>Dagim Bekele</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </p>
            </div>

            <div className="flex items-center gap-4 text-slate-400 font-medium">
              <span className="bg-slate-800 px-2 py-0.5 rounded text-[10px] text-slate-300 border border-slate-700">
                ISO 9001:2015 Certified
              </span>
              <span>•</span>
              <button onClick={() => navigate('/login')} className="text-emerald-400 hover:underline font-bold">
                Staff Login
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* ========================================================================= */}
      {/* MODAL 1: INTERACTIVE ONLINE APPOINTMENT BOOKING WIZARD                    */}
      {/* ========================================================================= */}
      {showBookModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 my-8 animate-fadeIn">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-100 text-emerald-900 rounded-2xl shadow-sm">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Schedule Patient Consultation</h3>
                  <p className="text-xs text-slate-500 font-medium">Connects directly to the Reception Desk worklist</p>
                </div>
              </div>
              <button onClick={() => setShowBookModal(false)} className="text-slate-400 hover:text-slate-900 font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleBookSubmit} className="space-y-4 text-xs">
              {/* Step 1: Patient Information */}
              <div className="space-y-3">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 block">
                  1. Patient Contact Information
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-900 mb-1">Patient Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bethlehem Abebe"
                      value={bookForm.patientName}
                      onChange={e => setBookForm({ ...bookForm, patientName: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-900 mb-1">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. +251 911 234 567"
                      value={bookForm.patientPhone}
                      onChange={e => setBookForm({ ...bookForm, patientPhone: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block font-semibold text-slate-900 mb-1">Email Address (Optional)</label>
                    <input
                      type="email"
                      placeholder="e.g. patient@gmail.com"
                      value={bookForm.patientEmail}
                      onChange={e => setBookForm({ ...bookForm, patientEmail: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-900 mb-1">Age</label>
                    <input
                      type="number"
                      value={bookForm.age}
                      onChange={e => setBookForm({ ...bookForm, age: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Step 2: Department & Doctor Selection */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 block">
                  2. Clinical Department & Specialist Doctor
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-900 mb-1">Specialty Department *</label>
                    <select
                      value={bookForm.department}
                      onChange={e => setBookForm({ ...bookForm, department: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                    >
                      <option value="General & Internal Medicine">General & Internal Medicine</option>
                      <option value="Pediatrics & Child Health">Pediatrics & Child Health</option>
                      <option value="Radiology & Imaging Center">Radiology & Imaging Center</option>
                      <option value="Obstetrics & Maternal Care">Obstetrics & Maternal Care</option>
                      <option value="Orthopedics & Trauma Center">Orthopedics & Trauma Center</option>
                      <option value="Cardiology & Vascular Wellness">Cardiology & Vascular Wellness</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-900 mb-1">Attending Specialist</label>
                    <select
                      value={bookForm.doctorName}
                      onChange={e => setBookForm({ ...bookForm, doctorName: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                    >
                      {SPECIALIST_DOCTORS.map(d => (
                        <option key={d.id} value={d.name}>
                          {d.name} ({d.department.split(' ')[0]})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-900 mb-1">Preferred Date *</label>
                    <input
                      type="date"
                      required
                      value={bookForm.date}
                      onChange={e => setBookForm({ ...bookForm, date: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-900 mb-1">Time Slot *</label>
                    <select
                      value={bookForm.timeSlot}
                      onChange={e => setBookForm({ ...bookForm, timeSlot: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-900"
                    >
                      <option value="08:30 AM">08:30 AM (Morning Slot)</option>
                      <option value="10:00 AM">10:00 AM (Morning Slot)</option>
                      <option value="11:30 AM">11:30 AM (Midday Slot)</option>
                      <option value="02:00 PM">02:00 PM (Afternoon Slot)</option>
                      <option value="03:30 PM">03:30 PM (Afternoon Slot)</option>
                      <option value="05:00 PM">05:00 PM (Evening Slot)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-900 mb-1">Reason for Visit / Symptoms</label>
                  <textarea
                    rows={2}
                    value={bookForm.reason}
                    onChange={e => setBookForm({ ...bookForm, reason: e.target.value })}
                    placeholder="e.g. Experiencing fever, headache, or routine follow-up"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium text-slate-900"
                  />
                </div>
              </div>

              {/* Informational Banner */}
              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-950 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Your appointment will be transmitted live to Reception. Payment occurs at the desk.</span>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBookModal(false)}
                  className="px-4 py-2.5 border border-slate-200 text-xs font-semibold rounded-xl text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Transmitting to Reception...' : 'Confirm & Transmit Appointment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: OFFICIAL APPOINTMENT VOUCHER                                     */}
      {/* ========================================================================= */}
      {showConfirmationSlip && confirmedAppointment && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6">
            <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
              <div className="flex items-center justify-center gap-2 text-slate-900 font-black text-lg">
                <HeartPulse className="w-6 h-6 text-emerald-600" />
                <span>MEDICARE GENERAL HOSPITAL</span>
              </div>
              <p className="text-xs text-slate-500 font-semibold">Official Online Consultation Voucher</p>
              <div className="inline-block bg-emerald-100 text-emerald-950 border border-emerald-300 px-3.5 py-0.5 rounded-full text-xs font-mono font-black mt-1">
                APT ID: {confirmedAppointment.appointmentId}
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Patient Full Name:</span>
                <strong className="text-slate-900 font-extrabold text-sm">{confirmedAppointment.patientName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contact Phone:</span>
                <span className="font-mono font-bold text-slate-900">{confirmedAppointment.patientPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Specialty Department:</span>
                <strong className="text-emerald-800 font-bold">{confirmedAppointment.department}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Attending Specialist:</span>
                <span className="font-semibold text-slate-900">{confirmedAppointment.doctorName}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-500">Scheduled Date & Time:</span>
                <strong className="text-slate-900 font-black">{confirmedAppointment.date} at {confirmedAppointment.timeSlot}</strong>
              </div>
            </div>

            <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl text-blue-950 text-xs space-y-1">
              <strong className="block font-bold">🏥 Reception Desk Check-In:</strong>
              <p className="text-[11px] leading-relaxed">
                Please present this voucher or provide your phone number at the <strong>Reception Desk / Card Room</strong> 10 minutes prior to your scheduled slot. Your file is now active in the hospital system.
              </p>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-[10px] text-slate-400">
              <span>Status: <strong className="text-emerald-700">TRANSMITTED TO QUEUE</strong></span>
              <span className="font-mono">Security Code: MC-VER-{Date.now().toString().slice(-6)}</span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmationSlip(false)}
                className="px-4 py-2 text-xs border border-slate-200 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 bg-slate-900 text-emerald-400 font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md hover:bg-slate-800"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Voucher</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PortfolioPage;
