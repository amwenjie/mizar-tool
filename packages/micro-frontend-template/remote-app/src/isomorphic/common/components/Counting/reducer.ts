import initialState from "./initialState";

export default function countingReducer(state = initialState, action) {
    switch (action.type) {
        case "countingAdd":
            return { ...state, count: state.count + 1 };
        case "countingMinus":
            return { ...state, count: state.count - 1 };
        default:
            return state;
    }
}
