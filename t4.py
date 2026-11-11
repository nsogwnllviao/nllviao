"""Legacy entry point kept for compatibility; delegates to testfinal."""
from main2 import run_prediction
__all__=["run_prediction"]
if __name__=="__main__":
    from testfinal import main
    main()
