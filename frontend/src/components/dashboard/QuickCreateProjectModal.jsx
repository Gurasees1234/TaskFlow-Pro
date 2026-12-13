import { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { GlassPanel } from '../ui/GlassPanel';
import { Button } from '../ui/Button';
import styles from './ModalOverlay.module.css';

const overlayVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

const panelVariants = {
  hidden: { opacity: 0, y: 24, scale: 0.97 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.2 } },
};

export const QuickCreateProjectModal = ({ onClose, onSubmit }) => {
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [team, setTeam] = useState('Development');
  const [priority, setPriority] = useState('medium');
  const [startDate, setStartDate] = useState(today);
  const [targetEndDate, setTargetEndDate] = useState(nextMonth);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const errs = {};
    if (!name.trim() || name.trim().length < 2) errs.name = 'Project name must be at least 2 characters';
    if (!key.trim() || key.trim().length < 2) errs.key = 'Project key must be 2–10 characters';
    if (!description.trim()) errs.description = 'Description is required';
    if (!startDate || !targetEndDate) errs.dates = 'Start and target end dates are required';
    if (startDate && targetEndDate && new Date(targetEndDate) < new Date(startDate)) {
      errs.dates = 'Target end date must not precede start date';
    }
    return errs;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    onSubmit({
      name: name.trim(),
      key: key.trim().toUpperCase(),
      description: description.trim(),
      team,
      priority,
      status: 'active',
      startDate,
      targetEndDate,
    });
  };

  return (
    <motion.div
      className={styles.overlay}
      variants={overlayVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onClose}
    >
      <motion.div
        variants={panelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => e.stopPropagation()}
        className={styles.modalShell}
      >
        <GlassPanel elevated padding="lg" className={styles.modal}>
          <div className={styles.modalHead}>
            <h2 className={styles.modalTitle}>Create Project</h2>
            <button type="button" onClick={onClose} className={styles.closeBtn} aria-label="Close">
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <label className={styles.label}>Project Name *</label>
                <input
                  type="text"
                  className={styles.input}
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    if (!key) {
                      const auto = val.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4);
                      if (auto.length >= 2) setKey(auto);
                    }
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="e.g. Customer Portal"
                  autoFocus
                />
                {errors.name && <span className={styles.error}>{errors.name}</span>}
              </div>

              <div className={styles.field}>
                <label className={styles.label}>Key *</label>
                <input
                  type="text"
                  maxLength={10}
                  className={styles.input}
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value.toUpperCase());
                    setErrors((prev) => ({ ...prev, key: undefined }));
                  }}
                  placeholder="TFP"
                />
                {errors.key && <span className={styles.error}>{errors.key}</span>}
              </div>
            </div>

            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <label className={styles.label}>Team</label>
                <select className={styles.select} value={team} onChange={(e) => setTeam(e.target.value)}>
                  <option value="Development">Development</option>
                  <option value="Design">Design</option>
                  <option value="Marketing">Marketing</option>
                </select>
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Priority</label>
                <select className={styles.select} value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div className={styles.fieldRow}>
              <div className={styles.field}>
                <label className={styles.label}>Start Date *</label>
                <input
                  type="date"
                  className={styles.input}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label}>Target End Date *</label>
                <input
                  type="date"
                  className={styles.input}
                  value={targetEndDate}
                  onChange={(e) => setTargetEndDate(e.target.value)}
                />
              </div>
            </div>
            {errors.dates && <span className={styles.error}>{errors.dates}</span>}

            <div className={styles.field}>
              <label className={styles.label}>Description *</label>
              <textarea
                className={styles.textarea}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setErrors((prev) => ({ ...prev, description: undefined }));
                }}
                placeholder="Brief project scope and milestone focus..."
                rows={3}
              />
              {errors.description && <span className={styles.error}>{errors.description}</span>}
            </div>

            <div className={styles.actions}>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary">Create Project</Button>
            </div>
          </form>
        </GlassPanel>
      </motion.div>
    </motion.div>
  );
};
