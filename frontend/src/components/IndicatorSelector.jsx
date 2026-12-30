// IndicatorSelector.js - Clickable boxes for indicators (not dropdown)
import "./IndicatorSelector.css";

function IndicatorSelector({ selectedIndicator, setIndicator, indicators }) {
  return (
    <div className="indicator-selector">
      <h3>Select Indicator:</h3>
      {indicators.map((ind) => (
        <div
          key={ind}
          className={`indicator-box ${ind === selectedIndicator ? 'selected' : ''}`}
          onClick={() => setIndicator(ind)}
        >
          {ind}
        </div>
      ))}
    </div>
  );
}

export default IndicatorSelector;
